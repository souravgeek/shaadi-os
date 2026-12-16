import {
  AlertTriangle, ArrowRight, BedDouble, Bell, BookOpen, CalendarDays, Check, ChevronDown, CircleDollarSign, ClipboardList, Clock, Copy,
  ExternalLink, FileText, Flower2, Globe, Heart, HelpCircle, Home, Inbox, IndianRupee, Info, LayoutGrid, Lightbulb, ListChecks, Lock, LogOut,
  MapPin, Menu as MenuIcon, MessageSquare, Phone, Plane, Plus, Presentation, RotateCcw, Search, Send, Settings, ShieldCheck, Sparkles, Star,
  Store, Timer, Trash2, Users, UtensilsCrossed, X, Wand2, Clock3, Mail, Download, Share2,
} from "lucide-react";

/** One line-icon set for the whole product (Part A §3.3: no emoji, no glyphs). */
const ICONS = {
  alert: AlertTriangle, arrow: ArrowRight, bed: BedDouble, bell: Bell, book: BookOpen, calendar: CalendarDays, check: Check, chevron: ChevronDown,
  money: CircleDollarSign, clipboard: ClipboardList, clock: Clock, copy: Copy, external: ExternalLink, file: FileText, flower: Flower2, globe: Globe,
  heart: Heart, help: HelpCircle, home: Home, inbox: Inbox, rupee: IndianRupee, info: Info, grid: LayoutGrid, idea: Lightbulb, tasks: ListChecks,
  lock: Lock, logout: LogOut, pin: MapPin, menu: MenuIcon, message: MessageSquare, phone: Phone, plane: Plane, plus: Plus, present: Presentation,
  reset: RotateCcw, search: Search, send: Send, settings: Settings, shield: ShieldCheck, sparkle: Sparkles, star: Star, store: Store, timer: Timer,
  trash: Trash2, users: Users, food: UtensilsCrossed, x: X, wand: Wand2, dayof: Clock3, mail: Mail, download: Download, share: Share2,
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, className, label }: { name: IconName; size?: number; className?: string; label?: string }) {
  const C = ICONS[name];
  return <C size={size} className={className} strokeWidth={1.75} aria-hidden={label ? undefined : true} aria-label={label} role={label ? "img" : undefined} />;
}
