import type { FieldOption } from '../tasks/TaskBase';
import { TaskRegistry } from '../tasks';
import { normalizeBoardType } from './constantsParser';

/**
 * Module (board type) level constraints on tasks.
 * Mirrors the module-type gating of the upstream TaskEditor.
 */

export const TASK_TYPE_KEY = 'sdowrite_task_type';
export const CAN_INST_KEY = 'sdowrite_can_inst';

/** HPM6E80 Universal Module */
export const HPM6E80_BOARD_TYPE = 0x05;

export interface BoardConstraint {
  /** Notice shown above the module's tasks */
  notice: string;
  /** Task types the module firmware enables */
  supportedTaskTypes: number[];
  /** CAN instances wired up on the module */
  canInstOptions: FieldOption[];
}

const BOARD_CONSTRAINTS: Record<number, BoardConstraint> = {
  [HPM6E80_BOARD_TYPE]: {
    notice:
      'HPM6E80 Universal Module firmware currently enables only the DJI Motor task ' +
      'and uses a single CAN bus (MCAN6 / CAN1). Other task types are disabled.',
    supportedTaskTypes: [0x05], // DJI Motor
    canInstOptions: [{ value: 1, label: 'CAN1 (JC6E80 MCAN6)' }],
  },
};

export function getBoardConstraint(
  boardType: number | undefined,
): BoardConstraint | undefined {
  return BOARD_CONSTRAINTS[boardType ?? -1];
}

export function isTaskSupportedForModule(
  boardType: number | undefined,
  taskType: number,
): boolean {
  const constraint = getBoardConstraint(boardType);
  return !constraint || constraint.supportedTaskTypes.includes(taskType);
}

/**
 * Why writing `fieldKey = value` on this module is rejected; null when allowed.
 * Shared by the UI guards and the diagnostics so they cannot drift apart.
 */
export function getBoardWriteViolation(
  boardType: number | undefined,
  fieldKey: string,
  value: number,
): string | null {
  const constraint = getBoardConstraint(boardType);
  if (!constraint) return null;

  if (
    fieldKey === TASK_TYPE_KEY &&
    !constraint.supportedTaskTypes.includes(value)
  ) {
    const taskName =
      TaskRegistry.getTask(value)?.getName() ?? `Task type ${value}`;
    const supported = constraint.supportedTaskTypes
      .map((t) => TaskRegistry.getTask(t)?.getName() ?? `type ${t}`)
      .join(', ');
    return `${taskName} is not enabled on this module (supported: ${supported})`;
  }

  if (
    fieldKey === CAN_INST_KEY &&
    !constraint.canInstOptions.some((opt) => opt.value === value)
  ) {
    const labels = constraint.canInstOptions.map((opt) => opt.label).join(', ');
    return `Only ${labels} is available on this module`;
  }

  return null;
}

/**
 * Attach module constraint info to the data sent to the webview:
 * `_boardNotice` / `_supportedTaskTypes` on the module, and per task
 * `_supportedOnBoard` plus locked options and inline errors.
 * Runs after enrichDataWithVisibility so it can layer on top of it.
 */
export function applyBoardConstraints(data: any): void {
  if (!data?.slaves || !Array.isArray(data.slaves)) return;

  for (const slave of data.slaves) {
    if (!slave || typeof slave !== 'object') continue;
    const sKey = Object.keys(slave)[0];
    const slaveData = slave[sKey];
    if (!slaveData || typeof slaveData !== 'object') continue;

    const boardType = normalizeBoardType(slaveData.board_type);
    const constraint = getBoardConstraint(boardType);
    if (!constraint) continue;

    slaveData._boardNotice = constraint.notice;
    slaveData._supportedTaskTypes = constraint.supportedTaskTypes;

    if (!Array.isArray(slaveData.tasks)) continue;

    for (const task of slaveData.tasks) {
      if (!task || typeof task !== 'object') continue;
      const tKey = Object.keys(task)[0];
      const taskData = task[tKey];
      if (!taskData || typeof taskData !== 'object') continue;

      const taskType = Number(taskData[TASK_TYPE_KEY]);
      // Unknown task types are reported by the field validation already
      if (!TaskRegistry.getTask(taskType)) continue;

      taskData._supportedOnBoard = isTaskSupportedForModule(boardType, taskType);

      const fieldErrors: Record<string, string> = {};
      if (!taskData._supportedOnBoard) {
        fieldErrors[TASK_TYPE_KEY] =
          getBoardWriteViolation(boardType, TASK_TYPE_KEY, taskType) ?? '';
      }

      const canInstValue = Number(taskData[CAN_INST_KEY]);
      const canInstViolation =
        taskData[CAN_INST_KEY] !== undefined
          ? getBoardWriteViolation(boardType, CAN_INST_KEY, canInstValue)
          : null;
      if (canInstViolation) {
        fieldErrors[CAN_INST_KEY] = canInstViolation;
      }

      if (constraint.canInstOptions && taskData[CAN_INST_KEY] !== undefined) {
        taskData._fieldValidOptions = {
          ...taskData._fieldValidOptions,
          [CAN_INST_KEY]: constraint.canInstOptions,
        };
        // Lock the field only while it holds an allowed value, so a wrong
        // value stays fixable from the UI
        taskData._fieldDisabled = {
          ...taskData._fieldDisabled,
          [CAN_INST_KEY]: !canInstViolation,
        };
      }

      if (Object.keys(fieldErrors).length > 0) {
        taskData._boardFieldErrors = fieldErrors;
      }
    }
  }
}
