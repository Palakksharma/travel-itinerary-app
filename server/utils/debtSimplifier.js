/**
 * Splitwise-style Debt Simplification Algorithm
 * 
 * Takes a populated trip document, computes net balances for all members,
 * and matches Debtors with Creditors to generate the minimum number of transactions
 * required to resolve the trip expenses.
 * 
 * Net Balance = Total Amount Paid - Total Amount Shared
 */
export default function simplifyDebts(trip) {
  const expenses = trip.expenses || [];
  
  // 1. Gather all unique participants in this trip
  const travelersMap = new Map();
  
  const addTraveler = (user) => {
    if (!user) return;
    const id = (user._id || user).toString();
    const name = user.name || 'Unknown';
    if (!travelersMap.has(id)) {
      travelersMap.set(id, { id, name, balance: 0 });
    }
  };

  // Add owner and participants
  addTraveler(trip.userId);
  if (Array.isArray(trip.participants)) {
    trip.participants.forEach(addTraveler);
  }

  // Also verify all expense paidBy and splitAmong users are in our map
  expenses.forEach(exp => {
    addTraveler(exp.paidBy);
    if (Array.isArray(exp.splitAmong)) {
      exp.splitAmong.forEach(share => addTraveler(share.userId));
    }
  });

  // 2. Accumulate net balances
  // Balance = Total Paid - Total Share
  expenses.forEach(exp => {
    const payerId = (exp.paidBy?._id || exp.paidBy).toString();
    const payer = travelersMap.get(payerId);
    if (payer) {
      payer.balance += exp.amount;
    }

    if (Array.isArray(exp.splitAmong)) {
      exp.splitAmong.forEach(share => {
        const userId = (share.userId?._id || share.userId).toString();
        const traveler = travelersMap.get(userId);
        if (traveler) {
          traveler.balance -= share.amount;
        }
      });
    }
  });

  // 3. Separate into Debtors (<0) and Creditors (>0)
  const debtors = [];
  const creditors = [];

  travelersMap.forEach(traveler => {
    // Round balance to 2 decimal places to avoid floating point precision issues
    traveler.balance = Math.round(traveler.balance * 100) / 100;
    if (traveler.balance < -0.01) {
      debtors.push({ ...traveler });
    } else if (traveler.balance > 0.01) {
      creditors.push({ ...traveler });
    }
  });

  // Sort debtors ascending (most negative first) and creditors descending (most positive first)
  debtors.sort((a, b) => a.balance - b.balance);
  creditors.sort((a, b) => b.balance - a.balance);

  // 4. Greedy match to simplify transactions
  const transactions = [];
  let debtorIdx = 0;
  let creditorIdx = 0;

  while (debtorIdx < debtors.length && creditorIdx < creditors.length) {
    const debtor = debtors[debtorIdx];
    const creditor = creditors[creditorIdx];

    const oweAmount = Math.abs(debtor.balance);
    const dueAmount = creditor.balance;
    const transactionAmount = Math.min(oweAmount, dueAmount);
    const roundedAmount = Math.round(transactionAmount * 100) / 100;

    if (roundedAmount > 0.01) {
      transactions.push({
        from: debtor.id,
        fromName: debtor.name,
        to: creditor.id,
        toName: creditor.name,
        amount: roundedAmount
      });
    }

    debtor.balance += transactionAmount;
    creditor.balance -= transactionAmount;

    if (Math.abs(debtor.balance) < 0.01) {
      debtorIdx++;
    }
    if (Math.abs(creditor.balance) < 0.01) {
      creditorIdx++;
    }
  }

  return transactions;
}
