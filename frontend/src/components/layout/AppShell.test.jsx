import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import AppShell from './AppShell';
import MenuBar from './MenuBar';
import CommandBar from './CommandBar';
import { makeCommandCtx } from '../../test/commandCtx';

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ currentUser: null, isAuthenticated: false, isAdmin: false, adminStatus: {}, logout: vi.fn() }) }));

afterEach(cleanup);

const shell = (props = {}) => render(
  <AppShell
    header={<><button type="button">Header action</button>{props.headerExtra}</>}
    rail={<nav className="shell-rail" aria-label="Side panes"><button type="button" className="rail-button">Components</button></nav>}
    paneTitle="Components" pane={<input aria-label="Search components" />} paneOpen paneOverlay
    canvas={<div>canvas</div>} results={null} inspector={null} status={null}
    {...props}
  />
);
const esc = () => fireEvent.keyDown(document.body, { key: 'Escape' });

describe('header landmark', () => {
  it('holds the menu bar and the command bar in one banner', () => {
    const ctx = makeCommandCtx();
    shell({ header: <><MenuBar ctx={ctx} /><CommandBar ctx={ctx} /></> });
    const banner = screen.getByRole('banner');
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(banner.contains(screen.getByRole('menubar', { name: 'Main menu' }))).toBe(true);
    expect(banner.contains(screen.getByRole('toolbar', { name: 'Commands' }))).toBe(true);
  });
});

describe('overlay side pane dismissal', () => {
  it('closes on Esc and returns focus to the rail', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane });
    esc();
    expect(onClosePane).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Components' }));
  });

  it('closes on a click outside the pane, but not inside the pane, rail or command bar', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane });
    fireEvent.pointerDown(screen.getByLabelText('Search components'));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Components' }));
    expect(onClosePane).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText('canvas'));
    expect(onClosePane).toHaveBeenCalledTimes(1);
  });

  it('consumes the canvas gesture that dismisses the pane, once', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane });
    const canvas = screen.getByText('canvas');
    const seen = [];
    ['mousedown', 'mouseup', 'click'].forEach((t) => canvas.addEventListener(t, () => seen.push(t)));
    const down = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    canvas.dispatchEvent(down);
    expect(onClosePane).toHaveBeenCalledTimes(1);
    expect(down.defaultPrevented).toBe(true);
    fireEvent.mouseDown(canvas);
    fireEvent.mouseUp(canvas);
    fireEvent.click(canvas);
    expect(seen).toEqual([]);
    fireEvent.click(canvas); // the gesture is over: later clicks pass
    expect(seen).toEqual(['click']);
  });

  it('closes on a click in another region without consuming it', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane, status: <div>status bar</div> });
    const down = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    screen.getByText('status bar').dispatchEvent(down);
    expect(onClosePane).toHaveBeenCalledTimes(1);
    expect(down.defaultPrevented).toBe(false);
  });

  it('leaves Esc to an open menu', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane, headerExtra: <div role="menu" aria-label="File" /> });
    esc();
    expect(onClosePane).not.toHaveBeenCalled();
  });

  it('leaves Esc to a focused input', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane });
    const input = screen.getByLabelText('Search components');
    input.focus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClosePane).not.toHaveBeenCalled();
  });

  it('does nothing while the pane is docked', () => {
    const onClosePane = vi.fn();
    shell({ onClosePane, paneOverlay: false });
    esc();
    fireEvent.pointerDown(screen.getByText('canvas'));
    expect(onClosePane).not.toHaveBeenCalled();
  });
});

describe('overlay inspector dismissal', () => {
  const inspectorShell = (props = {}) => shell({
    paneOpen: false,
    paneOverlay: false,
    inspectorOpen: true,
    inspectorOverlay: true,
    inspector: <aside aria-label="Inspector"><input aria-label="Inspector value" /></aside>,
    headerExtra: <button type="button" data-inspector-toggle="">Inspector</button>,
    ...props,
  });

  it('closes on Esc and focuses the Inspector toggle', () => {
    const onCloseInspector = vi.fn();
    inspectorShell({ onCloseInspector });
    esc();
    expect(onCloseInspector).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inspector' }));
  });

  it('does not close on a click outside (on the canvas)', () => {
    const onCloseInspector = vi.fn();
    inspectorShell({ onCloseInspector });
    fireEvent.pointerDown(screen.getByText('canvas'));
    expect(onCloseInspector).not.toHaveBeenCalled();
  });

  it('does nothing while the inspector is docked', () => {
    const onCloseInspector = vi.fn();
    inspectorShell({ onCloseInspector, inspectorOverlay: false });
    esc();
    expect(onCloseInspector).not.toHaveBeenCalled();
  });

  it('leaves Esc to an open menu or a focused input', () => {
    const onCloseInspector = vi.fn();
    const { unmount } = inspectorShell({
      onCloseInspector,
      headerExtra: <><button type="button" data-inspector-toggle="">Inspector</button><div role="menu" aria-label="File" /></>,
    });
    esc();
    expect(onCloseInspector).not.toHaveBeenCalled();
    unmount();

    inspectorShell({ onCloseInspector });
    const input = screen.getByLabelText('Inspector value');
    input.focus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onCloseInspector).not.toHaveBeenCalled();
  });

  it('closes only the inspector when both overlay side pane and overlay inspector are open', () => {
    const onClosePane = vi.fn();
    const onCloseInspector = vi.fn();
    inspectorShell({ paneOpen: true, paneOverlay: true, onClosePane, onCloseInspector });
    esc();
    expect(onCloseInspector).toHaveBeenCalledTimes(1);
    expect(onClosePane).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inspector' }));
  });
});

describe('page mode', () => {
  const page = (props = {}) => shell({
    mode: 'page', paneLabel: 'Catalogue list', rail: <nav aria-label="Side panes" />,
    results: <div>results</div>, inspector: <aside aria-label="Inspector">inspector</aside>,
    canvas: <div>details</div>, status: <span>status bar</span>, ...props,
  });

  it('renders the named list pane and the scrolling main, without rail, results or inspector', () => {
    const { container } = page();
    expect(container.querySelector('.app-shell').getAttribute('data-mode')).toBe('page');
    expect(screen.getByRole('complementary', { name: 'Catalogue list' })).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Side pane' })).toBeNull();
    expect(screen.getByRole('main').classList.contains('shell-page-main')).toBe(true);
    expect(screen.getByText('details')).toBeTruthy();
    expect(screen.getByText('status bar')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Side panes' })).toBeNull();
    expect(screen.queryByText('results')).toBeNull();
    expect(screen.queryByText('inspector')).toBeNull();
    expect(container.querySelector('.shell-results-area')).toBeNull();
  });

  it('the drawing mode keeps rail, results and inspector', () => {
    shell({ results: <div>results</div>, inspector: <aside aria-label="Inspector">inspector</aside> });
    expect(screen.getByRole('navigation', { name: 'Side panes' })).toBeTruthy();
    expect(screen.getByText('results')).toBeTruthy();
    expect(screen.getByText('inspector')).toBeTruthy();
  });

  it('Esc closes the overlay list and focuses the list toggle', () => {
    const onClosePane = vi.fn();
    page({ onClosePane, headerExtra: <button type="button" data-pane-toggle="">List</button> });
    esc();
    expect(onClosePane).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'List' }));
  });

  it('a click on the details closes the overlay list and is not consumed', () => {
    const onClosePane = vi.fn();
    page({ onClosePane });
    const details = screen.getByText('details');
    const seen = [];
    details.addEventListener('click', () => seen.push('click'));
    const down = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    details.dispatchEvent(down);
    fireEvent.click(details);
    expect(onClosePane).toHaveBeenCalledTimes(1);
    expect(down.defaultPrevented).toBe(false);
    expect(seen).toEqual(['click']);
  });
});
