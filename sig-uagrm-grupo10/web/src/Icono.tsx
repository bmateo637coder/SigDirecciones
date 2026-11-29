import { Accessibility, Baby, Bath, Bike, BookOpen, BriefcaseBusiness, BriefcaseMedical, Building2, Car, ClipboardList, Cross, DoorOpen, Droplets, Dumbbell, FireExtinguisher, Flame, FlaskConical, Flower, Footprints, Goal, HeartPulse, Landmark, LogOut, MapPin, Microscope, Monitor, ParkingSquare, Presentation, Printer, Route, School, Server, ShieldCheck, Store, Trees, Trophy, Umbrella, Users, Utensils, Wallet, Waves } from 'lucide-react'

const iconos = {
  'briefcase': BriefcaseBusiness, 'clipboard': ClipboardList, 'wallet': Wallet, 'school': School,
  'flask': FlaskConical, 'book-open': BookOpen, 'presentation': Presentation, 'microscope': Microscope,
  'users': Users, 'building': Building2, 'server': Server, 'monitor': Monitor, 'store': Store,
  'printer': Printer, 'utensils': Utensils, 'baby': Baby, 'heart-pulse': HeartPulse, 'cross': Cross,
  'door-open': DoorOpen, 'accessibility': Accessibility, 'flame': Flame, 'fire-extinguisher': FireExtinguisher,
  'shield-check': ShieldCheck, 'droplets': Droplets, 'tree-pine': Trees, 'trees': Trees,
  'car': Car, 'dumbbell': Dumbbell, 'footprints': Footprints, 'bike': Bike, 'landmark': Landmark,
  'briefcase-medical': BriefcaseMedical, 'log-out': LogOut, 'bath': Bath, 'goal': Goal, 'trophy': Trophy,
  'waves': Waves, 'flower': Flower, 'parking-square': ParkingSquare, 'umbrella': Umbrella, 'route': Route,
}
export function Icono({ nombre, size = 18 }: { nombre?: string | null; size?: number }) {
  const Icon = iconos[nombre as keyof typeof iconos] ?? MapPin
  return <Icon size={size} aria-hidden="true" strokeWidth={1.8} />
}
