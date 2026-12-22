import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type TabIconName =
  | 'home'
  | 'editing'
  | 'photographers'
  | 'rentals'
  | 'dashboard'
  | 'auth'
  | 'bookings'
  | 'schedule'
  | 'wallet'
  | 'profile'
  | 'security';

interface TabNavIconProps {
  name: TabIconName;
  active?: boolean;
  size?: number;
}

/**
 * Crisp 2px stroke vector icons for ICX Studios mobile bottom navigation.
 * Active state uses official warm sand (#E6D8C3) on obsidian (#09090B) pill.
 */
export function TabNavIcon({ name, active = false, size = 21 }: TabNavIconProps) {
  const color = active ? '#DFC28D' : '#8F887F';
  const strokeWidth = active ? 2.15 : 1.85;

  switch (name) {
    case 'home':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'editing':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'photographers':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2v11Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="12" cy="13" r="4" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );

    case 'rentals':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x="2"
            y="7"
            width="20"
            height="14"
            rx="2"
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 12h20"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'dashboard':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3" y="3" width="7" height="8" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
          <Rect x="14" y="3" width="7" height="5" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
          <Rect x="14" y="12" width="7" height="9" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
          <Rect x="3" y="15" width="7" height="6" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );

    case 'auth':
    case 'profile':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M4 20c0-3.8 3.6-6.5 8-6.5s8 2.7 8 6.5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'bookings':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3" y="4" width="18" height="16" rx="2" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M3 13h5l2 3h4l2-3h5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'schedule':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3" y="4" width="18" height="18" rx="2" stroke={color} strokeWidth={strokeWidth} />
          <Path
            d="M16 2v4M8 2v4M3 10h18"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'wallet':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Rect x="15" y="10" width="7" height="6" rx="1.5" stroke={color} strokeWidth={strokeWidth} />
        </Svg>
      );

    case 'security':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
  }
}
