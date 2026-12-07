import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import axios from 'axios';
import AllowedPipeClassesEditor from './AllowedPipeClassesEditor';

vi.mock('axios');
vi.mock('../../utils/dialogs', async (importOriginal) => ({ ...(await importOriginal()), notify: vi.fn() }));

const CLASSES = [1, 2, 3].map((id) => ({ id, code: `C${id}`, name: `Class ${id}`, rating_class: 'R', material_grade: 'M', roughness_mm: 0.05 }));

beforeEach(() => {
  axios.get = vi.fn().mockResolvedValue({ data: CLASSES });
  axios.put = vi.fn((url, body) => Promise.resolve({ data: body }));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const show = async (props) => {
  const onSaved = vi.fn();
  render(<AllowedPipeClassesEditor project={{ id: 'p1', allow_custom_pipes: true, allowed_pipe_classes: [1, 2] }} onSaved={onSaved} {...props} />);
  await screen.findByText('[C1]');
  return { onSaved, boxes: [1, 2, 3].map((n) => screen.getByText(`[C${n}]`).closest('label').querySelector('input')) };
};

describe('AllowedPipeClassesEditor', () => {
  it('an owner ticking the last missing class saves null (all allowed) and reports only that field', async () => {
    const { onSaved, boxes } = await show({ canEdit: true });
    fireEvent.click(boxes[2]);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(axios.put).toHaveBeenCalledWith('/api/projects/p1', { allowed_pipe_classes: null });
    expect(onSaved).toHaveBeenCalledWith({ allowed_pipe_classes: null });
  });

  it('an owner unticking a class sends the remaining ids', async () => {
    const { onSaved, boxes } = await show({ canEdit: true });
    fireEvent.click(boxes[0]);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ allowed_pipe_classes: [2] }));
    expect(axios.put).toHaveBeenCalledWith('/api/projects/p1', { allowed_pipe_classes: [2] });
  });

  it('a member sees disabled checkboxes and nothing is saved', async () => {
    const { onSaved, boxes } = await show({ canEdit: false });
    boxes.forEach((b) => expect(b.disabled).toBe(true));
    expect(boxes.map((b) => b.checked)).toEqual([true, true, false]);
    boxes[0].click();
    expect(axios.put).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('the filter narrows the list by code', async () => {
    await show({ canEdit: true });
    fireEvent.change(screen.getByLabelText('Filter pipe classes'), { target: { value: 'c2' } });
    expect(screen.queryByText('[C1]')).toBeNull();
    expect(screen.getByText('[C2]')).toBeTruthy();
  });
});
