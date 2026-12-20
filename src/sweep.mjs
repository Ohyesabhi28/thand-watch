import { scheduledSweep } from './common.mjs';

// Invoked every morning (09:00 IST) by EventBridge Scheduler.
export const handler = async (event = {}) => {
  const hours = Number(process.env.MISSED_AFTER_HOURS || 24);
  const flagged = await scheduledSweep(hours, event.target);
  console.log(JSON.stringify({ msg: 'daily sweep', hours, count: flagged.length }));
  return { flagged };
};
