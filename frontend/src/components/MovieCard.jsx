import React from 'react';
import { Link } from 'react-router-dom';

const MovieCard = ({ movie }) => {
  return (
    <Link
      to={`/movies/${movie._id}`}
      className="group flex flex-col bg-[#0f1422] rounded-2xl overflow-hidden border border-white/5 hover:border-red-500/20 transition duration-300 shadow-xl"
    >
      {/* Poster frame */}
      <div className="relative aspect-[2/3] bg-slate-950 overflow-hidden">
        <img
          src={movie.posterUrl || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500&auto=format&fit=crop&q=60'}
          alt={movie.title}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
          onError={(e) => {
            e.target.src = 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500&auto=format&fit=crop&q=60';
          }}
        />
        {/* Rating Badge */}
        {movie.rating !== undefined && (
          <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-md border border-white/10 text-amber-400 font-extrabold text-xs px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-md">
            <span className="text-amber-500">★</span>
            <span>{movie.rating.toFixed(1)}</span>
          </div>
        )}
      </div>

      {/* Movie Details info */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-white text-base md:text-lg mb-1 group-hover:text-red-500 transition line-clamp-1">
            {movie.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-400 text-xs mb-3">
            <span>{movie.duration} mins</span>
            <span>•</span>
            <span className="capitalize">{Array.isArray(movie.language) ? movie.language.join(', ') : movie.language}</span>
          </div>
        </div>

        {/* Genre badges list */}
        <div className="flex flex-wrap gap-1">
          {Array.isArray(movie.genre) && movie.genre.slice(0, 2).map((g) => (
            <span key={g} className="text-[10px] font-semibold bg-white/5 text-slate-300 px-2 py-0.5 rounded border border-white/5">
              {g}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
};

export default MovieCard;
