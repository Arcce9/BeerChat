// react-native-maps has no web implementation; the web build uses the venue list (BC-11) instead.
import { View } from 'react-native';
import type { ReactNode } from 'react';

export default function VenueMap({ style }: { style?: unknown; children?: ReactNode; [key: string]: unknown }) {
  return <View style={style as never} />;
}
export const Marker = (_props: Record<string, unknown>) => null;
