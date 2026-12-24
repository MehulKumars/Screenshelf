import Svg, { Circle, Path, Rect } from "react-native-svg";

const shapes = {
  wall: <><Rect x="3.5" y="4" width="7.200" height="9.500" rx="2" /><Rect x="13.300" y="4" width="7.200" height="5.500" rx="2" /><Rect x="3.500" y="16.300" width="7.200" height="3.700" rx="1.600" /><Rect x="13.300" y="12.300" width="7.200" height="7.700" rx="2" /></>,
  search: <><Circle cx="10.5" cy="10.5" r="6.5" /><Path d="M15.5 15.5L21 21" /></>,
  library: <><Rect x="4" y="5" width="4.5" height="12" rx="1.2" /><Rect x="10.5" y="3" width="4.5" height="14" rx="1.2" /><Path d="M17.5 6.2l3 10.6M3 20.5h18" /></>,
  folder: <Path d="M3.5 7.5a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z" />,
  vault: <><Rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><Path d="M8 10.5V7.8a4 4 0 018 0v2.7M12 14.5v2.2" /></>,
  mic: <><Rect x="9" y="3" width="6" height="11" rx="3" /><Path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" /></>,
  settings: <><Path d="M4 7h9M18.5 7H20M4 17h1.5M11 17h9" /><Circle cx="15.7" cy="7" r="2.6" /><Circle cx="8.3" cy="17" r="2.6" /></>,
  tidy: <Path d="M14.5 3.5L11 11M7.5 10.5l8 3.7M7 12.5c-.5 3-1.800 5-3.500 6.500 3 1.800 6.500 2.200 9.500 1.500 1-1.500 1.700-3.500 2-5.500" />,
  back: <Path d="M14.500 5L7.500 12l7 7" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  star: <Path d="M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z" />,
  share: <><Path d="M12 15V4M8 7.500L12 3.500l4 4" /><Path d="M6 11.500v7a1.500 1.500 0 001.500 1.500h9a1.500 1.500 0 001.500-1.500v-7" /></>,
  copy: <><Rect x="8.500" y="8.500" width="11" height="11" rx="2.200" /><Path d="M15.500 5.500a1.500 1.500 0 00-1.500-1.500H6a2 2 0 00-2 2v8a1.500 1.500 0 001.500 1.500" /></>,
  trash: <Path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12a1.500 1.500 0 001.500 1.500h6.400a1.500 1.500 0 001.500-1.500l.8-12M10.300 11v5.500M13.700 11v5.500" />,
  check: <Path d="M5 12.500l4.700 4.700L19.500 7.300" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  link: <Path d="M10 14a4 4 0 005.700 0l3-3A4 4 0 0013 5.300l-1 1M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700l1-1" />,
  phone: <Path d="M5 4.500h3.500l1.700 4.200-2 1.500a11 11 0 005.600 5.600l1.500-2 4.200 1.700V19a1.500 1.500 0 01-1.500 1.500A14.500 14.500 0 013.500 6 1.500 1.500 0 015 4.500z" />,
  mail: <><Rect x="3.500" y="5.500" width="17" height="13" rx="2" /><Path d="M4 7l8 6 8-6" /></>,
  key: <><Circle cx="8" cy="15.500" r="4" /><Path d="M11 12.500L19.500 4M16 7.500l2.500 2.500" /></>,
  edit: <Path d="M4.500 19.500l1-4L16 5a1.800 1.800 0 012.500 0l.5.500a1.800 1.800 0 010 2.500L8.500 18.500z" />,
  eye: <><Path d="M2.500 12s3.500-6.500 9.500-6.500S21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><Circle cx="12" cy="12" r="2.800" /></>,
  pause: <Path d="M8.500 5.500v13M15.500 5.500v13" />,
  play: <Path d="M7.500 5l11 7-11 7z" />,
  chevron: <Path d="M9.500 5.500L16 12l-6.500 6.500" />,
};

export type IconName = keyof typeof shapes;

export function Icon({ name, size = 24, color, filled }: { name: IconName; size?: number; color: string; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : "none"} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {shapes[name]}
    </Svg>
  );
}
