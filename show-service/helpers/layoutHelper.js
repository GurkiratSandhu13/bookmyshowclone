const generateSeatLayout = (rows, seatsPerRow) => {
  const layout = [];
  const startChar = 'A'.charCodeAt(0);
  for (let r = 0; r < rows; r++) {
    const rowLetter = String.fromCharCode(startChar + r);
    const row = [];
    for (let s = 1; s <= seatsPerRow; s++) {
      row.push(`${rowLetter}${s}`);
    }
    layout.push(row);
  }
  return layout;
};

module.exports = { generateSeatLayout };
