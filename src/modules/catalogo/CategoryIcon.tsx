import React from 'react';
import {
  Armchair,
  CakeSlice,
  Flame,
  Gift,
  Sparkles,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import type { CategoryIconKey } from './types';

export const CATEGORY_ICON_OPTIONS: Array<{ key: CategoryIconKey; label: string }> = [
  { key: 'armchair', label: 'Mobiliário' },
  { key: 'utensils', label: 'Louças' },
  { key: 'flame', label: 'Buffet' },
  { key: 'cake', label: 'Doces e bolos' },
  { key: 'sparkles', label: 'Decoração' },
  { key: 'gift', label: 'Kits' },
  { key: 'wrench', label: 'Serviços' },
];

export const CategoryIcon: React.FC<{
  icon: CategoryIconKey;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ icon, color = '#5B2FD8', size = 'md' }) => {
  const Icon =
    icon === 'armchair'
      ? Armchair
      : icon === 'utensils'
      ? UtensilsCrossed
      : icon === 'flame'
      ? Flame
      : icon === 'cake'
      ? CakeSlice
      : icon === 'sparkles'
      ? Sparkles
      : icon === 'gift'
      ? Gift
      : Wrench;

  const boxClass =
    size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : 'w-10 h-10 rounded-xl';
  const iconClass =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  return (
    <div
      className={`${boxClass} flex items-center justify-center shrink-0 border border-black/5`}
      style={{ backgroundColor: `${color}18`, color }}
    >
      <Icon className={iconClass} />
    </div>
  );
};
