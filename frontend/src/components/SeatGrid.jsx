import React from 'react';

const SeatGrid = ({ seatLayout, selectedSeats = [], onSeatClick }) => {
  const getSeatColorClass = (seat) => {
    const isSelected = selectedSeats.includes(seat.seatId);
    if (isSelected) {
      return 'bg-blue-600 border-blue-500 text-white cursor-pointer shadow-[0_0_10px_rgba(37,99,235,0.4)]';
    }

    switch (seat.status) {
      case 'available':
        switch (seat.tier) {
          case 'executive':
            return 'bg-cyan-950/45 border-cyan-500/40 text-cyan-400 hover:bg-cyan-600 hover:text-white cursor-pointer';
          case 'prime':
            return 'bg-amber-950/45 border-amber-500/40 text-amber-400 hover:bg-amber-600 hover:text-white cursor-pointer';
          case 'recliner':
            return 'bg-fuchsia-950/45 border-fuchsia-500/40 text-fuchsia-400 hover:bg-fuchsia-600 hover:text-white cursor-pointer';
          case 'normal':
          default:
            return 'bg-emerald-950/45 border-emerald-500/40 text-emerald-400 hover:bg-emerald-600 hover:text-white cursor-pointer';
        }
      case 'booked':
        return 'bg-red-950/30 border-red-500/20 text-red-500/40 cursor-not-allowed';
      case 'locked':
        return 'bg-amber-950/40 border-amber-500/30 text-amber-500/50 cursor-not-allowed';
      default:
        return 'bg-slate-800 border-slate-700 text-slate-400';
    }
  };

  return (
    <div className="space-y-3 mb-16 w-full max-w-2xl min-w-[500px] flex flex-col items-center">
      {seatLayout.map((row, rowIdx) => {
        // Guess the row letter from the first seat ID (e.g. A1 -> A)
        const rowLabel = row[0]?.seatId.replace(/[0-9]/g, '') || '';
        const currentTier = row[0]?.tier || 'normal';
        const prevRowTier = rowIdx > 0 ? seatLayout[rowIdx - 1][0]?.tier : null;
        const isNewTier = currentTier !== prevRowTier;

        const tierNameMap = {
          normal: 'Normal Class',
          executive: 'Executive Class',
          prime: 'Prime Class',
          recliner: 'Recliner Class'
        };

        return (
          <React.Fragment key={rowIdx}>
            {isNewTier && (
              <div className="w-full text-center mt-6 mb-2 flex items-center justify-center gap-4">
                <span className="h-[1px] bg-slate-800 flex-grow"></span>
                <span className="text-xs font-bold tracking-wider uppercase text-slate-500 select-none">
                  {tierNameMap[currentTier] || currentTier}
                </span>
                <span className="h-[1px] bg-slate-800 flex-grow"></span>
              </div>
            )}
            <div className="flex items-center gap-3 w-full justify-center">
              {/* Row Letter */}
              <span className="w-6 text-center text-xs font-bold text-slate-500">{rowLabel}</span>
              
              {/* Row Seats */}
              <div className="flex items-center gap-2">
                {row.map((seat) => {
                  const widthClass = seat.tier === 'recliner' ? 'w-14' : 'w-9';
                  return (
                    <button
                      key={seat.seatId}
                      onClick={() => onSeatClick && onSeatClick(seat)}
                      disabled={seat.status !== 'available'}
                      className={`h-9 rounded-lg border text-xs font-bold font-mono flex items-center justify-center transition duration-200 ${widthClass} ${getSeatColorClass(seat)}`}
                    >
                      {seat.seatId.replace(/[^0-9]/g, '')}
                    </button>
                  );
                })}
              </div>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default SeatGrid;
