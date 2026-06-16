const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  userName: { type: String, required: true },
  rating: { type: Number, required: true, min: 0, max: 10 },
  comment: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const MovieSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  genre: [{ type: String }],
  language: [{ type: String }],
  duration: { type: Number }, // in minutes
  releaseDate: { type: Date },
  rating: { type: Number, min: 0, max: 10, default: 0 },
  posterUrl: { type: String },
  trailerUrl: { type: String },
  cast: [{
    name: { type: String, required: true },
    role: { type: String, required: true }
  }],
  reviews: [ReviewSchema],
  isDeleted: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Movie', MovieSchema);
