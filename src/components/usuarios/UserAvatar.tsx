import { useState } from 'react';
import { buildUserInitials } from '../../utils/usuariosView';

interface UserAvatarProps {
  name: string;
  avatarColor?: string;
  avatarInitials?: string;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function UserAvatar({
  name,
  avatarColor = '#0D54B5',
  avatarInitials,
  photoUrl,
  size = 'md',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-14 w-14 text-lg'
        : 'h-10 w-10 text-sm';

  const cleanPhoto = photoUrl?.trim();
  const initials = avatarInitials || buildUserInitials(name);

  if (cleanPhoto && !imgFailed) {
    return (
      <img
        src={cleanPhoto}
        alt={name}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className={`${sizeClass} shrink-0 rounded-full border-2 border-white object-cover shadow-xs ring-1 ring-slate-200 dark:border-slate-800 dark:ring-slate-700`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border-2 border-white font-extrabold text-white shadow-xs ring-1 ring-slate-200/80 select-none dark:border-slate-800 dark:ring-slate-700`}
      style={{ backgroundColor: avatarColor }}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
