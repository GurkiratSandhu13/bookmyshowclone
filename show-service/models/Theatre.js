const mongoose = require('mongoose');

const SeatSchema = new mongoose.Schema({
  seatId: { type: String, required: true },
  tier: { type: String, enum: ['normal', 'executive', 'prime', 'recliner'], required: true }
}, { _id: false });

const ScreenSchema = new mongoose.Schema({
  screenNumber: { type: Number, required: true },
  totalSeats: { type: Number, required: true },
  seatLayout: [[SeatSchema]]
});

const TheatreSchema = new mongoose.Schema({
  name: { type: String, required: true },
  city: { type: String, required: true, index: true },
  address: { type: String },
  screens: [ScreenSchema],
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Theatre', TheatreSchema);
