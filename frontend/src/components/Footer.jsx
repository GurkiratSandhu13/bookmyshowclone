import React from 'react';

const Footer = () => {
  return (
    <footer className="w-full py-8 mt-auto border-t border-white/5 bg-[#080b12] text-center text-slate-500 text-xs">
      <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div>
          <span className="font-semibold text-slate-400">BOOKMYSHOW CLONE</span> &copy; {new Date().getFullYear()}. Built for pair-programming verification.
        </div>
        <div className="flex gap-6">
          <a href="#" className="hover:text-slate-300 transition">Privacy Policy</a>
          <a href="#" className="hover:text-slate-300 transition">Terms of Service</a>
          <a href="#" className="hover:text-slate-300 transition">Support</a>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
