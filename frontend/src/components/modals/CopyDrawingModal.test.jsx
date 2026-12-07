import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import axios from 'axios';
import CopyDrawingModal from './CopyDrawingModal';

vi.mock('axios');

const PROJECTS = [{ id: 'p1', title: 'Plant' }, { id: 'p2', title: 'Yard' }];
const SOURCE = { id: 'd1', title: 'Loop', project_id: 'p1', hasUnsavedChanges: false };

beforeEach(() => {
  axios.get = vi.fn().mockResolvedValue({ data: PROJECTS });
  axios.post = vi.fn().mockResolvedValue({ data: { id: 'd2', title: 'Copy of Loop' } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const open = async (source = SOURCE, props = {}) => {
  const onClose = vi.fn();
  const onCopied = vi.fn().mockResolvedValue();
  render(<CopyDrawingModal isOpen onClose={onClose} source={source} onCopied={onCopied} {...props} />);
  await waitFor(() => expect(screen.getByRole('option', { name: 'Yard' })).toBeTruthy());
  return { onClose, onCopied };
};
const nameInput = () => document.getElementById('copy-drawing-name');
const projectSelect = () => document.getElementById('copy-drawing-project');
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Create copy' }));

describe('CopyDrawingModal', () => {
  it('prefills "Copy of <title>" and the source project', async () => {
    await open();
    expect(nameInput().value).toBe('Copy of Loop');
    expect(projectSelect().value).toBe('p1');
  });

  it('a source without a project, or in a project the user is not in, defaults to No project', async () => {
    await open({ ...SOURCE, project_id: 'gone' });
    expect(projectSelect().value).toBe('');
  });

  it('posts the trimmed name and the chosen project, and opens the copy with that project', async () => {
    const { onCopied, onClose } = await open();
    fireEvent.change(nameInput(), { target: { value: '  Spare  ' } });
    fireEvent.change(projectSelect(), { target: { value: 'p2' } });
    submit();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(axios.post).toHaveBeenCalledWith('/api/diagrams/d1/copy', { title: 'Spare', project_id: 'p2' });
    expect(onCopied).toHaveBeenCalledWith({ id: 'd2', title: 'Copy of Loop' }, PROJECTS[1]);
  });

  it('No project posts project_id null', async () => {
    const { onClose } = await open();
    fireEvent.change(projectSelect(), { target: { value: '' } });
    submit();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(axios.post.mock.calls[0][1]).toEqual({ title: 'Copy of Loop', project_id: null });
  });

  it.each([[true, 1], [false, 0]])('unsaved changes=%s shows the last-saved note %s time(s)', async (hasUnsavedChanges, count) => {
    await open({ ...SOURCE, hasUnsavedChanges });
    expect(screen.queryAllByRole('note')).toHaveLength(count);
    if (count) expect(screen.getByRole('note').textContent).toBe('The copy is made from the last saved version.');
  });

  it('shows the server detail inline and keeps the dialog open', async () => {
    axios.post.mockRejectedValue({ response: { data: { detail: 'Name already used' } } });
    const { onClose, onCopied } = await open();
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe('Name already used');
    expect(onClose).not.toHaveBeenCalled();
    expect(onCopied).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Create copy' }).disabled).toBe(false);
  });

  it('closes without an error or a second copy when opening the finished copy fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { onClose, onCopied } = await open();
    onCopied.mockRejectedValue(new Error('open failed'));
    submit();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onCopied).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
    logged.mockRestore();
  });

  it('is busy while posting and does not post an empty name', async () => {
    let resolve;
    axios.post.mockReturnValue(new Promise((r) => { resolve = r; }));
    await open();
    fireEvent.change(nameInput(), { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Create copy' }).disabled).toBe(true);
    fireEvent.change(nameInput(), { target: { value: 'X' } });
    submit();
    const busy = await screen.findByRole('button', { name: 'Copying…' });
    expect(busy.disabled).toBe(true);
    expect(axios.post).toHaveBeenCalledTimes(1);
    resolve({ data: { id: 'd2' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create copy' })).toBeTruthy());
  });

  it('Cancel closes without posting', async () => {
    const { onClose } = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(axios.post).not.toHaveBeenCalled();
  });
});
