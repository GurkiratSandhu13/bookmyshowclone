const mongoose = require('mongoose');

const ScreenSchema = new mongoose.Schema({
  screenNumber: { type: Number, required: true },
  totalSeats: { type: Number, required: true },
  seatLayout: [[String]] // 2D array, e.g. [["A1","A2"],["B1","B2"]]
});

const TheatreSchema = new mongoose.Schema({
  name: { type: String, required: true },
  city: { type: String, required: true, index: true },
  address: { type: String },
  screens: [ScreenSchema],
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Theatre', TheatreSchema);
