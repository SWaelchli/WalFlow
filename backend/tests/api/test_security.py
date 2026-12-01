"""Security and deployment behaviour."""
import pytest


import asyncio
import hashlib
import json
import uuid

import pytest

import auth
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from routers.ws_simulation import origin_allowed
from starlette.requests import Request

from physics_refs import solve
from main import app
from db.database import init_db, SessionLocal
from db.models import User
from auth import hash_password, create_access_token
from limiter import get_client_ip
from services.lock_service import ConnectionManager, release_lock_after_disconnect, get_lock_status_info
from simulation.equipment.pipe import Pipe
from simulation.equipment.tank import Tank
from simulation.limits import SolveTimeout, solve_deadline, check_deadline


@pytest.fixture(scope="module", autouse=True)
def _db():
    init_db()


@pytest.fixture
def client():
    return TestClient(app)


def _user(role="user", status="approved"):
    db = SessionLocal()
    try:
        u = User(username=f"u_{uuid.uuid4().hex[:10]}", password_hash=hash_password("secret_pass_1"), role=role, status=status)
        db.add(u)
        db.commit()
        db.refresh(u)
        token = create_access_token(data={"sub": u.id, "username": u.username, "role": u.role})
        return u.id, {"Authorization": f"Bearer {token}"}, token
    finally:
        db.close()


def _drop_other_admins(keep_id):
    db = SessionLocal()
    try:
        db.query(User).filter(User.role == "admin", User.id != keep_id).update({"role": "user"})
        db.commit()
    finally:
        db.close()


def _request(xff=None, peer="10.0.0.9"):
    headers = [(b"x-forwarded-for", xff.encode())] if xff else []
    return Request({"type": "http", "headers": headers, "client": (peer, 1234), "method": "GET", "path": "/", "query_string": b""})


# ---------------------------------------------------------------- password hashes
def _legacy_hash(password, salt="ab12cd34"):
    return f"{salt}${hashlib.pbkdf2_hmac('sha256', password.encode(), salt.encode(), 100000).hex()}"


def test_password_hash_round_trip_in_the_current_format():
    h = hash_password("secret_pass_1")
    scheme, iterations, salt, digest = h.split("$")
    assert (scheme, int(iterations)) == ("pbkdf2_sha256", auth.PASSWORD_HASH_ITERATIONS)
    assert auth.verify_password("secret_pass_1", h) and not auth.verify_password("secret_pass_2", h)
    assert hash_password("secret_pass_1") != h                    # fresh salt every time
    assert not auth.password_needs_rehash(h)


def test_production_work_factor_is_at_least_owasp_minimum():
    from conftest import REAL_PASSWORD_HASH_ITERATIONS
    assert REAL_PASSWORD_HASH_ITERATIONS >= 600_000


@pytest.mark.parametrize("stored, needs_rehash", [
    pytest.param(_legacy_hash("secret_pass_1"), True, id="legacy_salt_dollar_hash"),
    pytest.param("pbkdf2_sha256$10$salt$00", True, id="lower_iteration_count"),
    pytest.param("garbage", False, id="malformed_is_not_rehashed"),
])
def test_legacy_and_weak_hashes(stored, needs_rehash, work_factor_above_legacy):
    assert auth.password_needs_rehash(stored) is needs_rehash
    if stored != "garbage":
        assert not auth.verify_password("wrong_password", stored)


def test_legacy_hash_still_verifies():
    assert auth.verify_password("secret_pass_1", _legacy_hash("secret_pass_1"))


@pytest.mark.parametrize("stored", ["", "garbage", "a$b$c", "pbkdf2_sha256$x$salt$00", "pbkdf2_sha256$1000$salt"])
def test_malformed_hash_never_verifies(stored):
    assert auth.verify_password("secret_pass_1", stored) is False


def test_login_upgrades_a_legacy_hash(client, work_factor_above_legacy):
    user_id, _, _ = _user()
    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        username = user.username
        user.password_hash = _legacy_hash("secret_pass_1")
        db.commit()
    finally:
        db.close()
    for _ in range(2):                                            # the upgraded hash keeps working
        assert client.post("/api/auth/login", json={"username": username, "password": "secret_pass_1"}).status_code == 200
        db = SessionLocal()
        try:
            stored = db.get(User, user_id).password_hash
        finally:
            db.close()
        assert stored.startswith("pbkdf2_sha256$") and not auth.password_needs_rehash(stored)
    assert client.post("/api/auth/login", json={"username": username, "password": "wrong_password"}).status_code == 401


def test_dummy_hash_is_current_format_and_matches_nothing():
    h = auth.dummy_password_hash()
    assert h.split("$")[0:2] == ["pbkdf2_sha256", str(auth.PASSWORD_HASH_ITERATIONS)]
    assert not auth.password_needs_rehash(h) and h == auth.dummy_password_hash()
    assert not any(auth.verify_password(p, h) for p in ("", "secret_pass_1", "password"))


def test_unknown_user_login_does_the_same_work_and_gives_the_same_answer(client, monkeypatch):
    user_id, _, _ = _user()
    db = SessionLocal()
    try:
        username = db.get(User, user_id).username
    finally:
        db.close()
    calls = []
    real = auth._pbkdf2_hex
    monkeypatch.setattr(auth, "_pbkdf2_hex", lambda *a: calls.append(a[2]) or real(*a))
    unknown = client.post("/api/auth/login", json={"username": f"nobody_{uuid.uuid4().hex}", "password": "x"})
    unknown_calls = list(calls)
    calls.clear()
    wrong = client.post("/api/auth/login", json={"username": username, "password": "wrong_password"})
    assert (unknown.status_code, unknown.json()) == (wrong.status_code, wrong.json())
    assert unknown.status_code == 401
    assert unknown_calls == calls == [auth.PASSWORD_HASH_ITERATIONS]


# ---------------------------------------------------------------- websocket origin
@pytest.mark.parametrize("origin, host, allowed", [
    pytest.param(None, "flow-calculation.com", True, id="no_origin_header"),
    pytest.param("http://localhost:5173", "localhost:8000", True, id="dev_server"),
    pytest.param("https://flow-calculation.com", "flow-calculation.com", True, id="same_host"),
    pytest.param("https://Flow-Calculation.com/", "flow-calculation.com", True, id="case_and_trailing_slash"),
    pytest.param("http://myserver:8080", "myserver", True, id="host_without_port_compares_name_only"),
    pytest.param("https://flow-calculation.com", "flow-calculation.com:8443", False, id="host_port_differs_from_default_port"),
    pytest.param("https://flow-calculation.com", "flow-calculation.com:443", True, id="https_default_port_matches"),
    pytest.param("http://myserver:8080", "myserver:8080", True, id="explicit_ports_match"),
    pytest.param("http://localhost:3000", "localhost:8000", False, id="other_local_port"),
    pytest.param("https://evil.com", "flow-calculation.com", False, id="foreign_origin"),
    pytest.param("https://flow-calculation.com.evil.com", "flow-calculation.com", False, id="host_as_prefix_of_foreign"),
    pytest.param("https://evil.com", None, False, id="foreign_origin_without_host"),
    pytest.param("null", "flow-calculation.com", False, id="opaque_origin"),
    pytest.param("http://[x", "x", False, id="malformed_origin"),
    pytest.param("https://x.com", "[bad", False, id="malformed_host"),
    pytest.param("ftp://x", "x", False, id="other_scheme"),
    pytest.param("https://a.com/x", "a.com", False, id="origin_with_path"),
])
def test_origin_allowed_table(origin, host, allowed, monkeypatch):
    monkeypatch.delenv("WALFLOW_ALLOWED_ORIGINS", raising=False)
    assert origin_allowed(origin, host) is allowed


@pytest.mark.parametrize("environment, origin, allowed", [
    pytest.param("development", "http://192.168.1.20:5173", True, id="lan_dev_server_in_development"),
    pytest.param(None, "http://10.0.0.5:5173", True, id="lan_dev_server_without_environment"),
    pytest.param("production", "http://192.168.1.20:5173", False, id="lan_dev_server_refused_in_production"),
    pytest.param("development", "http://8.8.8.8:5173", False, id="public_ip_refused"),
    pytest.param("development", "http://192.168.1.20:3000", False, id="private_ip_other_port_refused"),
])
def test_dev_lan_origin_rule(environment, origin, allowed, monkeypatch):
    monkeypatch.delenv("WALFLOW_ALLOWED_ORIGINS", raising=False)
    if environment is None:
        monkeypatch.delenv("ENVIRONMENT", raising=False)
    else:
        monkeypatch.setenv("ENVIRONMENT", environment)
    assert origin_allowed(origin, "127.0.0.1:8000") is allowed


def test_configured_origins_are_allowed(monkeypatch):
    monkeypatch.setenv("WALFLOW_ALLOWED_ORIGINS", "https://app.example.org, https://other.example.org/")
    assert origin_allowed("https://app.example.org", "api.internal")
    assert origin_allowed("https://other.example.org", "api.internal")
    assert not origin_allowed("https://evil.example", "api.internal")


def test_unusable_configured_origins_are_ignored_and_urls_normalised(monkeypatch):
    from routers.ws_simulation import _extra_allowed_origins
    monkeypatch.setenv("WALFLOW_ALLOWED_ORIGINS", "*, https://x.com/path, http://[x, https://App.Example.com/")
    assert _extra_allowed_origins() == frozenset({"https://app.example.com"})
    assert origin_allowed("https://app.example.com", "api.internal")
    assert not origin_allowed("https://evil.com", "api.internal")


def test_websocket_handshake_with_foreign_origin_is_closed(monkeypatch):
    monkeypatch.delenv("WALFLOW_ALLOWED_ORIGINS", raising=False)
    with pytest.raises(WebSocketDisconnect) as exc:
        with TestClient(app).websocket_connect("/ws/simulate", headers={"origin": "https://evil.example"}):
            pass
    assert exc.value.code == 1008
    monkeypatch.setenv("WALFLOW_ALLOWED_ORIGINS", "https://evil.example")
    with TestClient(app).websocket_connect("/ws/simulate", headers={"origin": "https://evil.example"}) as ws:
        ws.send_text(json.dumps({"action": "run_simulation"}))
        assert json.loads(ws.receive_text())["status"] == "waiting"


# ---------------------------------------------------------------- proxy headers
def test_spoofed_left_entry_is_ignored(monkeypatch):
    monkeypatch.delenv("WALFLOW_TRUSTED_PROXY_HOPS", raising=False)
    # the client sent "1.1.1.1"; nginx appended the real peer
    assert get_client_ip(_request("1.1.1.1, 203.0.113.7")) == "203.0.113.7"
    assert get_client_ip(_request("2.2.2.2, 203.0.113.7")) == "203.0.113.7"


def test_hops_and_fallbacks(monkeypatch):
    monkeypatch.setenv("WALFLOW_TRUSTED_PROXY_HOPS", "2")
    assert get_client_ip(_request("9.9.9.9, 203.0.113.7, 172.18.0.2")) == "203.0.113.7"
    assert get_client_ip(_request("172.18.0.2")) == "10.0.0.9"          # fewer entries than hops: socket peer
    monkeypatch.setenv("WALFLOW_TRUSTED_PROXY_HOPS", "0")
    assert get_client_ip(_request("1.1.1.1, 2.2.2.2")) == "10.0.0.9"    # header ignored
    assert get_client_ip(_request()) == "10.0.0.9"


# ---------------------------------------------------------------- solver deadline and batch limits
def test_deadline_stops_the_solver():
    nodes = {"a": Tank("A", fluid_level=3.0), "b": Tank("B", fluid_level=0.0)}
    edges = [{"source": "a", "target": "b", "pipe": Pipe("p", 5, 0.05)}]
    assert solve(nodes, edges)["success"]   # solves without a deadline
    with pytest.raises(SolveTimeout):
        with solve_deadline(1e-9):
            solve(nodes, edges)


def test_deadline_is_per_block_and_resets():
    with pytest.raises(SolveTimeout):
        with solve_deadline(1e-9):
            check_deadline()
    check_deadline()   # no deadline outside the block


def _graph(n_nodes, n_cases=0):
    return {
        "nodes": [{"id": f"t{i}", "type": "tank", "position": {"x": i, "y": 0}, "data": {}} for i in range(n_nodes)],
        "edges": [],
        "cases": [{"id": f"c{i}", "name": f"Case {i}", "is_base": i == 0} for i in range(n_cases)],
    }


def test_batch_size_limits(client, monkeypatch):
    monkeypatch.setenv("WALFLOW_MAX_NODES", "3")
    monkeypatch.setenv("WALFLOW_MAX_CASES", "2")
    assert client.post("/api/simulation/batch", json=_graph(4)).status_code == 413
    assert client.post("/api/simulation/batch", json=_graph(2, n_cases=3)).status_code == 413
    assert client.post("/api/simulation/batch", json=_graph(2, n_cases=2)).status_code == 200


def test_batch_timeout_is_a_case_error(client, monkeypatch):
    monkeypatch.setenv("WALFLOW_SOLVE_TIMEOUT_S", "0.000001")
    graph = {
        "nodes": [{"id": "a", "type": "tank", "position": {"x": 0, "y": 0}, "data": {}},
                  {"id": "b", "type": "tank", "position": {"x": 1, "y": 0}, "data": {}}],
        "edges": [{"id": "e", "source": "a", "target": "b", "sourceHandle": "port-0", "targetHandle": "port-0",
                   "data": {"length_m": 5, "diameter_m": 0.05}}],
    }
    resp = client.post("/api/simulation/batch", json=graph)
    assert resp.status_code == 200
    result = resp.json()["results"][0]
    assert result["status"] == "error" and "time limit" in result["error_message"]


def test_websocket_rejects_oversized_graph(monkeypatch):
    monkeypatch.setenv("WALFLOW_MAX_NODES", "1")
    with TestClient(app).websocket_connect("/ws/simulate") as ws:
        ws.send_text(json.dumps({"action": "run_simulation", "graph": _graph(2)}))
        reply = json.loads(ws.receive_text())
    assert reply["status"] == "error" and "too large" in reply["message"]


def test_websocket_rejected_graph_discards_the_previous_model():
    with TestClient(app).websocket_connect("/ws/simulate") as ws:
        ws.send_text(json.dumps({"action": "run_simulation", "graph": _graph(2)}))
        ws.receive_text()
        ws.send_text(json.dumps({"action": "run_simulation", "graph": {"nodes": "x"}}))
        assert json.loads(ws.receive_text())["status"] == "error"
        ws.send_text(json.dumps({"action": "run_simulation"}))
        assert json.loads(ws.receive_text())["status"] == "waiting"


# ---------------------------------------------------------------- simulation socket access
def test_anonymous_user_can_use_the_simulation_socket(monkeypatch):
    monkeypatch.delenv("WALFLOW_REQUIRE_WS_AUTH", raising=False)
    with TestClient(app).websocket_connect("/ws/simulate") as ws:
        ws.send_text(json.dumps({"action": "run_simulation"}))
        assert json.loads(ws.receive_text())["status"] == "waiting"


def test_anonymous_user_cannot_join_a_diagram(monkeypatch):
    monkeypatch.delenv("WALFLOW_REQUIRE_WS_AUTH", raising=False)
    with TestClient(app).websocket_connect("/ws/simulate") as ws:
        ws.send_text(json.dumps({"action": "join_diagram", "diagram_id": "x"}))
        reply = json.loads(ws.receive_text())
    assert reply["status"] == "error" and reply["context"] == "join_diagram"


# ---------------------------------------------------------------- admin accounts
def test_last_admin_cannot_be_demoted_disabled_or_deleted(client):
    admin_id, headers, _ = _user("admin")
    _drop_other_admins(admin_id)
    assert client.put(f"/api/admin/users/{admin_id}/role", json={"role": "user"}, headers=headers).status_code == 400
    assert client.post(f"/api/admin/users/{admin_id}/reject", headers=headers).status_code == 400
    assert client.delete(f"/api/admin/users/{admin_id}", headers=headers).status_code == 400
    # with a second admin the first may step down
    _user("admin")
    assert client.put(f"/api/admin/users/{admin_id}/role", json={"role": "user"}, headers=headers).status_code == 200


def test_disabled_user_loses_access_at_once(client):
    _, admin_headers, _ = _user("admin")
    user_id, user_headers, _ = _user()
    assert client.get("/api/auth/me", headers=user_headers).status_code == 200
    assert client.post(f"/api/admin/users/{user_id}/reject", headers=admin_headers).status_code == 200
    assert client.get("/api/auth/me", headers=user_headers).status_code == 403
    assert client.post("/api/auth/refresh", headers=user_headers).status_code == 403
    # re-enabling restores access
    assert client.post(f"/api/admin/users/{user_id}/approve", headers=admin_headers).status_code == 200
    assert client.get("/api/auth/me", headers=user_headers).status_code == 200


def test_pipe_manager_can_be_assigned(client):
    _, admin_headers, _ = _user("admin")
    user_id, _, _ = _user()
    assert client.put(f"/api/admin/users/{user_id}/role", json={"role": "pipe_manager"}, headers=admin_headers).status_code == 200
    assert client.put(f"/api/admin/users/{user_id}/role", json={"role": "root"}, headers=admin_headers).status_code == 400


# ---------------------------------------------------------------- first administrator
SETUP_TOKEN = "s3tup-token-value"


def _no_admin_env(monkeypatch, environment, token):
    """A database without an administrator, and the deployment environment of the case."""
    _drop_other_admins("")
    for name, value in (("ENVIRONMENT", environment), ("WALFLOW_ADMIN_SETUP_TOKEN", token)):
        monkeypatch.delenv(name, raising=False) if value is None else monkeypatch.setenv(name, value)


def _user_count(username):
    db = SessionLocal()
    try:
        return db.query(User).filter(User.username == username).count()
    finally:
        db.close()


@pytest.mark.parametrize("environment, env_token, sent, expected", [
    pytest.param("production", None, None, 201, id="production_open_without_configured_token"),
    pytest.param("production", None, SETUP_TOKEN, 201, id="production_sent_token_ignored_without_configured_token"),
    pytest.param("production", "   ", None, 201, id="production_whitespace_token_counts_as_unset"),
    pytest.param("production", SETUP_TOKEN, None, 403, id="production_configured_token_is_required"),
    pytest.param("production", SETUP_TOKEN, "wrong", 403, id="production_wrong_token"),
    pytest.param("production", SETUP_TOKEN, SETUP_TOKEN, 201, id="production_right_token"),
    pytest.param(None, None, None, 201, id="no_environment_open_without_configured_token"),
    pytest.param(None, SETUP_TOKEN, None, 403, id="no_environment_configured_token_is_required"),
    pytest.param(None, SETUP_TOKEN, SETUP_TOKEN, 201, id="no_environment_right_token"),
])
def test_first_admin_setup_needs_a_configured_token(client, monkeypatch, environment, env_token, sent, expected):
    _no_admin_env(monkeypatch, environment, env_token)
    username = f"first_{uuid.uuid4().hex[:8]}"
    body = {"username": username, "password": "admin_secret_pass", **({} if sent is None else {"setup_token": sent})}
    resp = client.post("/api/auth/setup-admin", json=body)
    assert resp.status_code == expected
    assert _user_count(username) == (1 if expected == 201 else 0)
    if expected == 201:
        assert resp.json()["role"] == "admin"


@pytest.mark.parametrize("environment, env_token, admin_exists, required", [
    pytest.param("production", None, False, False, id="production_without_token_or_admin"),
    pytest.param(None, SETUP_TOKEN, False, True, id="no_environment_token_without_admin"),
    pytest.param("production", SETUP_TOKEN, False, True, id="production_token_without_admin"),
    pytest.param("production", SETUP_TOKEN, True, False, id="no_token_needed_once_an_admin_exists"),
])
def test_admin_status_tells_whether_a_setup_token_is_needed(client, monkeypatch, environment, env_token, admin_exists, required):
    _no_admin_env(monkeypatch, environment, env_token)
    if admin_exists:
        _user("admin")
    resp = client.get("/api/auth/admin-status")
    assert resp.json()["admin_exists"] is admin_exists
    assert resp.json()["setup_token_required"] is required
    assert SETUP_TOKEN not in resp.text


def test_registering_without_an_admin_never_creates_one(client, monkeypatch):
    _no_admin_env(monkeypatch, None, None)
    username = f"reg_{uuid.uuid4().hex[:8]}"
    resp = client.post("/api/auth/register", json={"username": username, "password": "user_secret_pass"})
    assert resp.status_code == 201
    assert (resp.json()["role"], resp.json()["status"]) == ("user", "pending_approval")
    assert client.post("/api/auth/login", json={"username": username, "password": "user_secret_pass"}).status_code == 403


# ---------------------------------------------------------------- diagram locks and saves
def _standalone_diagram(client, headers, data="{}"):
    resp = client.post("/api/diagrams", json={"title": "D", "diagram_data": data}, headers=headers)
    assert resp.status_code == 201
    return resp.json()


def test_standalone_checkout_and_lock_status_are_owner_only(client):
    _, owner, _ = _user()
    _, other, _ = _user()
    d = _standalone_diagram(client, owner)
    assert client.post(f"/api/diagrams/{d['id']}/checkout", headers=other).status_code == 403
    assert client.get(f"/api/diagrams/{d['id']}/lock-status", headers=other).status_code == 403
    assert client.get(f"/api/diagrams/{d['id']}/lock-status", headers=owner).status_code == 200


def test_join_diagram_needs_access_and_owner_gets_in(client, monkeypatch):
    monkeypatch.delenv("WALFLOW_REQUIRE_WS_AUTH", raising=False)
    _, owner, owner_token = _user()
    _, _, other_token = _user()
    d = _standalone_diagram(client, owner)
    with TestClient(app).websocket_connect(f"/ws/simulate?token={other_token}") as ws:
        ws.send_text(json.dumps({"action": "join_diagram", "diagram_id": d["id"]}))
        assert json.loads(ws.receive_text())["context"] == "join_diagram"
    with TestClient(app).websocket_connect(f"/ws/simulate?token={owner_token}") as ws:
        ws.send_text(json.dumps({"action": "join_diagram", "diagram_id": d["id"]}))
        ws.send_text(json.dumps({"action": "run_simulation"}))   # the first reply is the simulation one: join sent no error
        assert json.loads(ws.receive_text())["status"] == "waiting"


def test_join_diagram_server_fault_is_not_reported_as_a_login_problem(monkeypatch):
    monkeypatch.delenv("WALFLOW_REQUIRE_WS_AUTH", raising=False)

    def _broken(token, db):
        raise RuntimeError("database exploded 7f3a")

    monkeypatch.setattr("routers.ws_simulation.get_user_from_token", _broken)
    with TestClient(app).websocket_connect("/ws/simulate?token=whatever") as ws:
        ws.send_text(json.dumps({"action": "join_diagram", "diagram_id": "x"}))
        reply = json.loads(ws.receive_text())
    assert reply["status"] == "error" and reply["context"] == "join_diagram"
    assert "Sign in" not in reply["message"]
    assert "database exploded" not in reply["message"] and "RuntimeError" not in reply["message"]


class _FakeSocket:
    def __init__(self):
        self.sent = []

    async def send_text(self, text):
        self.sent.append(json.loads(text))


def test_lock_is_released_when_the_last_socket_of_the_holder_closes():
    async def scenario():
        from services.lock_service import acquire_lock
        manager = ConnectionManager()
        diagram_id = f"d_{uuid.uuid4().hex}"
        a1, a2, watcher = _FakeSocket(), _FakeSocket(), _FakeSocket()
        await manager.connect(a1, diagram_id, "user-a", "tab-1")
        await manager.connect(a2, diagram_id, "user-a", "tab-1")
        await manager.connect(watcher, diagram_id, "user-b")
        acquire_lock(diagram_id, "user-a", "A", session_id="tab-1")
        await release_lock_after_disconnect(manager, manager.disconnect(a1))
        assert get_lock_status_info(diagram_id) is not None            # a second socket of the tab is still open
        await release_lock_after_disconnect(manager, manager.disconnect(a2))
        assert get_lock_status_info(diagram_id) is None
        assert watcher.sent and watcher.sent[-1]["action"] == "lock_released"
        assert watcher.sent[-1]["reason"] == "disconnected"
    asyncio.run(scenario())


def test_lock_survives_a_reconnect_within_the_grace_period():
    async def scenario():
        from services.lock_service import acquire_lock
        manager = ConnectionManager()
        diagram_id = f"d_{uuid.uuid4().hex}"
        holder, watcher = _FakeSocket(), _FakeSocket()
        await manager.connect(holder, diagram_id, "user-a", "tab-1")
        await manager.connect(watcher, diagram_id, "user-b")
        acquire_lock(diagram_id, "user-a", "A", session_id="tab-1")
        # network drop, reconnect after 20 ms, grace 50 ms: lock stays
        watch = asyncio.create_task(release_lock_after_disconnect(manager, manager.disconnect(holder), grace_s=0.05))
        await asyncio.sleep(0.02)
        await manager.connect(_FakeSocket(), diagram_id, "user-a", "tab-1")
        await watch
        assert get_lock_status_info(diagram_id) is not None
        assert not watcher.sent
        # no reconnect: released after the grace and announced
        info = manager.disconnect(next(iter(manager.websocket_users.keys() - {watcher})))
        await release_lock_after_disconnect(manager, info, grace_s=0.05)
        assert get_lock_status_info(diagram_id) is None
        assert watcher.sent[-1]["action"] == "lock_released" and watcher.sent[-1]["reason"] == "disconnected"
    asyncio.run(scenario())


# ---------------------------------------------------------------- one lock per user and per tab
def _project_diagrams(client, headers, n=2):
    pid = client.post("/api/projects", json={"title": "locks"}, headers=headers).json()["id"]
    ids = []
    for _ in range(n):
        r = client.post("/api/diagrams", json={"title": "D", "diagram_data": "{}", "project_id": pid}, headers=headers)
        assert r.status_code == 201
        ids.append(r.json()["id"])
    return ids


def test_checking_out_another_diagram_releases_the_previous_lock(client):
    from services.lock_service import acquire_lock, release_other_locks_of_user
    _, owner, _ = _user()
    a, b = _project_diagrams(client, owner)
    assert client.post(f"/api/diagrams/{a}/checkout", headers=owner).status_code == 200
    assert client.get(f"/api/diagrams/{a}/lock-status", headers=owner).json()["is_locked"] is True
    assert client.post(f"/api/diagrams/{b}/checkout", headers=owner).status_code == 200
    assert client.get(f"/api/diagrams/{a}/lock-status", headers=owner).json()["is_locked"] is False
    assert client.get(f"/api/diagrams/{b}/lock-status", headers=owner).json()["is_locked"] is True
    # service level: a lock on another diagram is released and reported
    svc_user, svc_a, svc_b = f"u_{uuid.uuid4().hex}", f"d_{uuid.uuid4().hex}", f"d_{uuid.uuid4().hex}"
    acquire_lock(svc_a, svc_user, "x", session_id="tab-1")
    released = release_other_locks_of_user(svc_user, svc_b)
    assert [d for d, _lock in released] == [svc_a]
    assert get_lock_status_info(svc_a) is None


@pytest.mark.parametrize("method, session, expected", [
    pytest.param("checkout", "tab-2", 409, id="other_tab_cannot_checkout"),
    pytest.param("put", "tab-2", 409, id="other_tab_cannot_save"),
    pytest.param("checkin", "tab-2", 403, id="other_tab_cannot_checkin"),
    pytest.param("checkout", "tab-1", 200, id="holder_tab_refreshes"),
    pytest.param("put", "tab-1", 200, id="holder_tab_saves"),
    pytest.param("checkout", None, 200, id="client_without_tab_id_counts_as_holder"),
    pytest.param("put", None, 200, id="save_without_tab_id_counts_as_holder"),
])
def test_lock_belongs_to_one_tab_of_the_user(client, method, session, expected):
    _, owner, _ = _user()
    (d,) = _project_diagrams(client, owner, 1)
    held = {**owner, "X-Walflow-Session": "tab-1"}
    assert client.post(f"/api/diagrams/{d}/checkout", headers=held).status_code == 200
    headers = {**owner, **({"X-Walflow-Session": session} if session else {})}
    url = f"/api/diagrams/{d}"
    if method == "put":
        r = client.put(url, json={"diagram_data": '{"v":2}'}, headers=headers)
    else:
        r = client.post(f"{url}/{method}", headers=headers)
    assert r.status_code == expected
    if method == "checkout" and expected == 409:
        assert r.headers["X-Lock-Reason"] == "other_tab"


def test_resume_checkout_never_steals_the_lock_from_a_newer_drawing(client):
    from services.lock_service import acquire_lock, user_holds_other_lock
    _, owner, _ = _user()
    a, b = _project_diagrams(client, owner)
    tab1 = {**owner, "X-Walflow-Session": "tab-1"}
    tab2 = {**owner, "X-Walflow-Session": "tab-2"}

    def resume(headers, d):
        return client.post(f"/api/diagrams/{d}/checkout?resume=true", headers=headers)

    def locked(d):
        return client.get(f"/api/diagrams/{d}/lock-status", headers=owner).json()["is_locked"]

    assert resume(tab1, a).status_code == 200                      # free and nothing else held: taken
    assert resume(tab1, a).status_code == 200 and locked(a)        # holder tab: lease refreshed
    assert client.post(f"/api/diagrams/{b}/checkout", headers=tab2).status_code == 200   # plain checkout moves the lock
    assert not locked(a) and locked(b)
    moved = resume(tab1, a)                                        # tab-1 heartbeat after the move
    assert moved.status_code == 409 and moved.headers["X-Lock-Reason"] == "moved"
    assert locked(b) and not locked(a)
    assert resume(tab1, b).status_code == 409 and resume(tab1, b).headers["X-Lock-Reason"] == "other_tab"
    assert locked(b)
    assert resume(tab2, b).status_code == 200 and locked(b)        # other locks of the holder stay untouched
    # another user is refused with its own reason
    _, other_user, _ = _user()
    r = client.post(f"/api/diagrams/{b}/checkout?resume=true", headers=other_user)
    assert r.status_code in (403, 409)
    if r.status_code == 409:
        assert r.headers["X-Lock-Reason"] == "other_user"
    # service helper
    svc_user, svc_a, svc_b = f"u_{uuid.uuid4().hex}", f"d_{uuid.uuid4().hex}", f"d_{uuid.uuid4().hex}"
    acquire_lock(svc_a, svc_user, "x", session_id="tab-1")
    assert user_holds_other_lock(svc_user, svc_b) is True
    assert user_holds_other_lock(svc_user, svc_a) is False
    assert user_holds_other_lock(f"u_{uuid.uuid4().hex}", svc_b) is False


def test_saving_a_free_project_diagram_does_not_lock_it(client):
    _, owner, _ = _user()
    (d,) = _project_diagrams(client, owner, 1)
    headers = {**owner, "X-Walflow-Session": "tab-1"}
    # content, title and description each need a checkout first, and a refused save takes no lock
    for body in ({"diagram_data": '{"v":2}'}, {"title": "T"}, {"description": "x"}):
        r = client.put(f"/api/diagrams/{d}", json=body, headers=headers)
        assert r.status_code == 409 and "check out" in r.json()["detail"].lower()
    assert client.get(f"/api/diagrams/{d}/lock-status", headers=owner).json()["is_locked"] is False


def test_project_diagram_is_renamed_only_with_the_lock_and_standalone_freely(client):
    _, owner, _ = _user()
    (d,) = _project_diagrams(client, owner, 1)
    tab = {**owner, "X-Walflow-Session": "tab-1"}
    assert client.post(f"/api/diagrams/{d}/checkout", headers=tab).status_code == 200
    r = client.put(f"/api/diagrams/{d}", json={"title": "Renamed", "description": "new"}, headers=tab)
    assert r.status_code == 200 and (r.json()["title"], r.json()["description"]) == ("Renamed", "new")
    other_tab = {**owner, "X-Walflow-Session": "tab-2"}
    assert client.put(f"/api/diagrams/{d}", json={"title": "Hijack"}, headers=other_tab).status_code == 409
    standalone = _standalone_diagram(client, owner)
    assert client.put(f"/api/diagrams/{standalone['id']}", json={"title": "Mine"}, headers=owner).json()["title"] == "Mine"


@pytest.mark.parametrize("env, expected", [
    pytest.param("30", 120, id="short_lease_is_raised_to_two_heartbeats"),
    pytest.param(None, 180, id="default"),
    pytest.param("600", 600, id="longer_lease_is_kept"),
    pytest.param("abc", 180, id="invalid_falls_back_to_default"),
])
def test_lock_lease_never_below_two_heartbeats(monkeypatch, env, expected):
    from services.lock_service import lock_lease_s
    if env is None:
        monkeypatch.delenv("WALFLOW_LOCK_LEASE_S", raising=False)
    else:
        monkeypatch.setenv("WALFLOW_LOCK_LEASE_S", env)
    assert lock_lease_s() == expected


class _DeadSocket(_FakeSocket):
    async def send_text(self, text):
        raise RuntimeError("connection closed")


@pytest.mark.parametrize("reconnects", [
    pytest.param(False, id="dead_socket_releases_lock_after_grace"),
    pytest.param(True, id="reconnect_within_grace_keeps_lock"),
])
def test_failed_broadcast_send_is_treated_as_disconnect(monkeypatch, reconnects):
    monkeypatch.setenv("WALFLOW_LOCK_DISCONNECT_GRACE_S", "0.05")

    async def scenario():
        from services.lock_service import acquire_lock
        manager = ConnectionManager()
        diagram_id = f"d_{uuid.uuid4().hex}"
        holder, watcher = _DeadSocket(), _FakeSocket()
        await manager.connect(holder, diagram_id, "user-a", "tab-1")
        await manager.connect(watcher, diagram_id, "user-b")
        acquire_lock(diagram_id, "user-a", "A", session_id="tab-1")
        await manager.broadcast_to_diagram(diagram_id, {"action": "ping"})
        assert holder not in manager.websocket_users
        if reconnects:
            await manager.connect(_FakeSocket(), diagram_id, "user-a", "tab-1")
        await asyncio.gather(*manager._background)
        if reconnects:
            assert get_lock_status_info(diagram_id) is not None
            assert all(m["action"] != "lock_released" for m in watcher.sent)
        else:
            assert get_lock_status_info(diagram_id) is None
            assert watcher.sent[-1]["action"] == "lock_released" and watcher.sent[-1]["reason"] == "disconnected"
    asyncio.run(scenario())


@pytest.mark.parametrize("socket_tab", [
    pytest.param(None, id="socket_without_tab_id_keeps_lock_of_a_tab"),
    pytest.param("tab-2", id="socket_of_another_tab_keeps_lock"),
    pytest.param("tab-1", id="socket_of_the_holder_tab_releases_lock"),
])
def test_only_the_holder_tab_disconnect_releases_the_lock(monkeypatch, socket_tab):
    monkeypatch.setenv("WALFLOW_LOCK_DISCONNECT_GRACE_S", "0.01")

    async def scenario():
        from services.lock_service import acquire_lock
        manager = ConnectionManager()
        diagram_id = f"d_{uuid.uuid4().hex}"
        sock = _FakeSocket()
        await manager.connect(sock, diagram_id, "user-a", socket_tab)
        acquire_lock(diagram_id, "user-a", "A", session_id="tab-1")
        await release_lock_after_disconnect(manager, manager.disconnect(sock), grace_s=0.01)
        assert (get_lock_status_info(diagram_id) is None) == (socket_tab == "tab-1")
    asyncio.run(scenario())


def test_stale_save_is_rejected_and_current_save_accepted(client):
    _, owner, _ = _user()
    d = _standalone_diagram(client, owner, '{"v":1}')
    first = client.put(f"/api/diagrams/{d['id']}", json={"diagram_data": '{"v":2}', "base_updated_at": d["updated_at"]}, headers=owner)
    assert first.status_code == 200
    # a second tab still holds the version from before the first save
    stale = client.put(f"/api/diagrams/{d['id']}", json={"diagram_data": '{"v":3}', "base_updated_at": d["updated_at"]}, headers=owner)
    assert stale.status_code == 409 and stale.headers.get("X-Walflow-Conflict") == "stale"
    ok = client.put(f"/api/diagrams/{d['id']}", json={"diagram_data": '{"v":3}', "base_updated_at": first.json()["updated_at"]}, headers=owner)
    assert ok.status_code == 200 and ok.json()["diagram_data"] == '{"v":3}'


# ---------------------------------------------------------------- save notices
def test_unchanged_save_does_not_move_updated_at(client):
    _, owner, _ = _user()
    d = _standalone_diagram(client, owner, '{"v":1}')
    same = client.put(f"/api/diagrams/{d['id']}", json={"diagram_data": '{"v":1}', "base_updated_at": d["updated_at"]}, headers=owner)
    assert same.status_code == 200 and same.json()["updated_at"] == d["updated_at"]


def test_notices_are_coalesced(monkeypatch):
    monkeypatch.setenv("WALFLOW_COLLAB_BROADCAST_INTERVAL_S", "0.2")

    async def scenario():
        manager = ConnectionManager()
        ws = _FakeSocket()
        await manager.connect(ws, "d1", "u")
        for i in range(5):
            await manager.notify_diagram_updated("d1", {"action": "diagram_updated", "n": i})
        assert [m["n"] for m in ws.sent] == [0]            # first goes out at once, the rest wait
        await asyncio.sleep(0.4)
        assert [m["n"] for m in ws.sent] == [0, 4]         # one trailing notice with the newest content
    asyncio.run(scenario())
