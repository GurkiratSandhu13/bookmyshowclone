const generateSeatLayout = (argsOrRows, seatsPerRow) => {
  let rows, seats, tierRowMap;

  if (typeof argsOrRows === 'object' && argsOrRows !== null) {
    rows = argsOrRows.rows;
    seats = argsOrRows.seatsPerRow;
    tierRowMap = argsOrRows.tierRowMap || {};
  } else {
    rows = argsOrRows;
    seats = seatsPerRow;
    tierRowMap = {};
  }

  // Fallback default: if no mapping is provided, map everything to normal
  if (Object.keys(tierRowMap).length === 0) {
    tierRowMap = { normal: Array.from({ length: rows }, (_, i) => i + 1) };
  }

  const layout = [];
  const startChar = 'A'.charCodeAt(0);

  // Helper to find tier by 1-indexed row number
  const getTierForRawIndex = (rowIndex1Based) => {
    for (const [tier, rowNumbers] of Object.entries(tierRowMap)) {
      if (Array.isArray(rowNumbers) && rowNumbers.includes(rowIndex1Based)) {
        return tier;
      }
    }
    return 'normal'; // fallback default
  };

  for (let r = 0; r < rows; r++) {
    const rowLetter = String.fromCharCode(startChar + r);
    const row = [];
    const tier = getTierForRawIndex(r + 1); // 1-indexed row number

    for (let s = 1; s <= seats; s++) {
      row.push({
        seatId: `${rowLetter}${s}`,
        tier: tier
      });
    }
    layout.push(row);
  }
  return layout;
};

module.exports = { generateSeatLayout };
