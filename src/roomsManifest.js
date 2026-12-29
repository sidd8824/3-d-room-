import { createRequire } from 'node:module';

// Single manifest for Villa 512 Multi-Room Residence Hub.
// Future rooms (Rooms 3–8) can be appended here cleanly.
export const ROOMS = [
  {
    id: 'master',
    number: '01',
    title: 'Master Bedroom Suite',
    subtitle: 'Onyx Wave · Walk-In Dress & Safe · Master Spa Bath',
    dimensions: '27′-6″ × 20′-0″',
    area: '550 sq ft',
    features: ['Backlit Onyx Wall', 'Sculpted Wave Ceiling', 'Interactive Safe & Wardrobes', 'Spa Bathroom'],
    hostedHref: './rooms/master/index.html',
    offlineHref: './master-suite.html',
    thumb: 'master',
  },
  {
    id: 'kids',
    number: '02',
    title: "Kids' Sculptural Suite",
    subtitle: 'Topographic Wave Relief · Twin-Ring Ceiling · 3 Royal Study Desks',
    dimensions: '14′-7″ × 20′-0″',
    area: '292 sq ft',
    features: ['3D Contour Feature Wall', '3 Separate Royal Study Desks', 'Nested Chrome Ceiling Drums', 'Interactive Wardrobes'],
    hostedHref: './rooms/kids/index.html',
    offlineHref: './kids-room.html',
    thumb: 'kids',
  },
];
