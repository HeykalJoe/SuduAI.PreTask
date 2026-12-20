const URGENCY_WINDOW_DAYS = 14;
const QUANTITY_REFERENCE = 1000;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

function calculatePriority(order, now = new Date()) {
  if (order.status === 'Completed') {
    return {
      priorityScore: null,
      priorityBand: 'N/A',
      priorityReasons: ['Order completed'],
    };
  }

  const dueDate = Date.parse(`${order.dueDate}T00:00:00.000Z`);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysUntilDue = Math.round((dueDate - today) / DAY_IN_MILLISECONDS);
  const urgencyScore = daysUntilDue <= 0
    ? 100
    : Math.max(0, Math.min(100, ((URGENCY_WINDOW_DAYS - daysUntilDue) / URGENCY_WINDOW_DAYS) * 100));
  const quantityScore = Math.min(
    100,
    (Math.log1p(order.quantity) / Math.log1p(QUANTITY_REFERENCE)) * 100,
  );
  const priorityScore = Math.round((urgencyScore * 0.7) + (quantityScore * 0.3));
  const priorityBand = priorityScore >= 80 ? 'Urgent' : priorityScore >= 60 ? 'High' : 'Normal';
  const dueReason = daysUntilDue < 0
    ? `Overdue by ${Math.abs(daysUntilDue)} day${Math.abs(daysUntilDue) === 1 ? '' : 's'}`
    : daysUntilDue === 0
      ? 'Due today'
      : `Due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`;

  return {
    priorityScore,
    priorityBand,
    priorityReasons: [dueReason, `${order.quantity.toLocaleString()} units`],
  };
}

module.exports = { calculatePriority };
