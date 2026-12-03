import { getScheduleDataset, scheduleLabel, DEFAULT_SCHEDULE_STANDARD } from './pipe_schedules';
import { resolvePipeSelection, findPipeClass } from './pipeDefaults';

/** Size text of a nominal diameter: NPS in inches (`2"`) where the catalogue has one, else `DN50`. */
export function npsLabel(dn, scheduleStd, scheduleOptions) {
  const info = getScheduleDataset(scheduleStd || DEFAULT_SCHEDULE_STANDARD, scheduleOptions).find((p) => Number(p.dn) === Number(dn));
  return info && !String(info.nps).toUpperCase().startsWith('DN') ? `${info.nps}"` : `DN${dn}`;
}

/** Size, schedule and pipe class of a pipe as text, for the CSV export. */
export function pipeSummaryText(data, scheduleOptions, classList) {
  const sel = resolvePipeSelection(data, scheduleOptions);
  const cls = findPipeClass(classList, sel.classId);
  return {
    size: sel.isCustomId ? 'Custom ID' : npsLabel(sel.dn, sel.scheduleStandard, scheduleOptions),
    schedule: sel.isCustomId ? '' : scheduleLabel(sel.sch),
    pipeClass: sel.classId === 'manual' ? 'Custom / Manual' : (cls ? cls.code : (data.pipe_class_code || sel.classId)),
  };
}
