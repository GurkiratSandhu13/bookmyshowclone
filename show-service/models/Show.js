const mongoose = require('mongoose');

const ShowSchema = new mongoose.Schema({
  movieId: { type: String, required: true, index: true }, // reference to Movie Catalog Service
  theatreId: { type: mongoose.Schema.Types.ObjectId, ref: 'Theatre', required: true, index: true },
  screenNumber: { type: Number, required: true },
  showDate: { type: Date, required: true },
  showTime: { type: String, required: true }, // "14:30"
  language: { type: String },
  format: { type: String, enum: ['2D', '3D', 'IMAX'], required: true },
  totalSeats: { type: Number, required: true },
  availableSeats: { type: Number, required: true },
  bookedSeats: [{ type: String }], // ["A1", "A2"]
  tierPricing: {
    normal: { type: Number },
    executive: { type: Number },
    prime: { type: Number },
    recliner: { type: Number }
  },
  status: { type: String, enum: ['active', 'cancelled', 'housefull'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Show', ShowSchema);
