import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Languages,
  LogOut,
  Moon,
  Settings2,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { logout } from '../../hooks/use-auth';
import { errorMessage } from '../../lib/error-messages';
import { t, useLocale } from '../../lib/i18n';
import { useAuth, can } from '../../stores/auth';
import { usePreferences } from '../../stores/preferences';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
  DropdownMenuItemIndicator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '../ui/dropdown-menu';

export function UserMenu({ online }: { online: boolean }) {
  useLocale();
  const user = useAuth((s) => s.user)!;
  const preferences = usePreferences();
  const navigate = useNavigate();
  const signOut = useMutation({
    mutationFn: () => logout(),
    onError: (error) => toast.error(errorMessage(error)),
  });
  const dark =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <DropdownMenu dir={preferences.language === 'en' ? 'ltr' : 'rtl'}>
      <DropdownMenuTrigger asChild>
        <button type="button" className="header-user-trigger">
          <span className="header-user-avatar" aria-hidden="true">
            {user.name.slice(0, 1).toUpperCase()}
            <span className={online ? 'header-user-status online' : 'header-user-status'} />
          </span>
          <span className="header-user-name">{user.name}</span>
          <span className="sr-only">{online ? t('Online workspace') : t('Offline')}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => navigate('/profile')}>
          <UserRound size={16} />
          {t('My account & sessions')}
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          checked={dark}
          onCheckedChange={(checked) => preferences.setTheme(checked ? 'dark' : 'light')}
        >
          <Moon size={16} />
          {t('Dark mode')}
          <span className="account-menu-check">
            <DropdownMenuItemIndicator>
              <Check size={14} />
            </DropdownMenuItemIndicator>
          </span>
        </DropdownMenuCheckboxItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Languages size={16} />
            {t('Language')}
            <ChevronRight className="account-menu-chevron" size={14} />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={preferences.language}
              onValueChange={(value) => preferences.setLanguage(value as 'en' | 'ur' | 'ar')}
            >
              {(
                [
                  ['en', 'English'],
                  ['ur', 'اردو'],
                  ['ar', 'العربية'],
                ] as const
              ).map(([value, label]) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  <span lang={value}>{label}</span>
                  <span className="account-menu-check">
                    <DropdownMenuItemIndicator>
                      <Check size={14} />
                    </DropdownMenuItemIndicator>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {can('projects.read') && (
          <DropdownMenuItem onSelect={() => navigate('/settings')}>
            <Settings2 size={16} />
            {t('Settings')}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signOut.isPending} onSelect={() => signOut.mutate()}>
          <LogOut size={16} />
          {t('Sign out')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
