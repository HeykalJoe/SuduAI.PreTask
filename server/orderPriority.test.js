const { calculatePriority } = require('./orderPriority');

describe('production order priority', () => {
  const now = new Date('2026-12-16T12:00:00.000Z');

  test('scores a large order due soon as urgent and explains the score', () => {
    const priority = calculatePriority({
      quantity: 500,
      status: 'Pending',
      dueDate: '2026-12-18',
    }, now);

    expect(priority).toEqual({
      priorityScore: 87,
      priorityBand: 'Urgent',
      priorityReasons: ['Due in 2 days', '500 units'],
    });
  });

  test('caps urgency for overdue orders and excludes completed orders', () => {
    const overdue = calculatePriority({
      quantity: 1000,
      status: 'In Progress',
      dueDate: '2026-12-15',
    }, now);
    const completed = calculatePriority({
      quantity: 1000,
      status: 'Completed',
      dueDate: '2026-12-15',
    }, now);

    expect(overdue.priorityScore).toBe(100);
    expect(overdue.priorityReasons[0]).toBe('Overdue by 1 day');
    expect(completed).toEqual({
      priorityScore: null,
      priorityBand: 'N/A',
      priorityReasons: ['Order completed'],
    });
  });
});
