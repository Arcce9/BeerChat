import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Switch, StyleSheet, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker } from '@/components/VenueMap';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import PeopleHere from '@/components/PeopleHere';
import MatchScreen from '@/components/MatchScreen';
import ChatScreen from '@/components/ChatScreen';
import { msUntil, pinActionFor } from '@/lib/logic';

type Venue = { id: string; name: string; lat: number; lng: number };
type Pin = {
  user_id: string;
  venue_id: string;
  status: 'heading' | 'arrived';
  discoverable: boolean;
};
type Counts = { heading: number; arrived: number };
type MatchRow = {
  id: string;
  user_a: string;
  user_b: string;
  venue_id: string;
  created_at: string;
  expires_at: string;
};
type Match = {
  id: string;
  myName: string;
  myInterests: string[];
  theirName: string;
  theirInterests: string[];
  venueName: string;
  createdAt: string;
  expiresAt: string;
};

export default function MapHome({ userId }: { userId: string }) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [pin, setPin] = useState<Pin | null>(null);
  const [selected, setSelected] = useState<Venue | null>(null);
  const [peopleVenue, setPeopleVenue] = useState<Venue | null>(null);
  const [counts, setCounts] = useState<Counts>({ heading: 0, arrived: 0 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pinsVersion, setPinsVersion] = useState(0);
  // the web build has no map tiles, so it opens on the venue list
  const [showList, setShowList] = useState(Platform.OS === 'web');
  const [match, setMatch] = useState<Match | null>(null);
  const [showMatchScreen, setShowMatchScreen] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const matchRef = useRef<Match | null>(null);
  const venuesRef = useRef<Venue[]>([]);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    supabase
      .from('venues')
      .select('id, name, lat, lng')
      .then(({ data }) => setVenues(data ?? []));
  }, []);

  useEffect(() => {
    venuesRef.current = venues;
  }, [venues]);

  // own pin — refetched on mount and whenever any pin changes (own or others')
  useEffect(() => {
    supabase
      .from('pins')
      .select('user_id, venue_id, status, discoverable')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => setPin(data));
  }, [userId, pinsVersion]);

  // anonymous counts for whichever venue's sheet is open. Identities are only visible to people
  // checked in at the same venue (RLS, SEC-1), so counts come from an aggregate-only function.
  useEffect(() => {
    if (!selected) return;
    supabase
      .rpc('venue_counts', { target_venue: selected.id })
      .then(({ data }) => setCounts(data?.[0] ?? { heading: 0, arrived: 0 }));
  }, [selected, pinsVersion]);

  // live updates: anyone's check-in/leave/visibility change bumps pinsVersion.
  // postgres_changes alone is not enough: RLS drops UPDATE events whose new row
  // is no longer visible to the subscriber (turning discoverable OFF), so every
  // mutation also sends a data-free "refetch" broadcast on the same channel.
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  useEffect(() => {
    const channel = supabase
      .channel('pins-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pins' },
        () => setPinsVersion((v) => v + 1)
      )
      .on('broadcast', { event: 'pins' }, () => setPinsVersion((v) => v + 1))
      .subscribe();
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, []);

  const notifyPresenceChanged = () => {
    channelRef.current?.send({ type: 'broadcast', event: 'pins' });
  };

  // shared enrichment for a raw matches row: fetch both profiles + resolve venue name
  const buildMatch = async (row: MatchRow): Promise<Match> => {
    const otherId = row.user_a === userId ? row.user_b : row.user_a;
    const venue = venuesRef.current.find((v) => v.id === row.venue_id);
    const [{ data: me }, { data: them }] = await Promise.all([
      supabase.from('profiles').select('display_name, interests').eq('id', userId).maybeSingle(),
      supabase.from('profiles').select('display_name, interests').eq('id', otherId).maybeSingle(),
    ]);
    return {
      id: row.id,
      myName: me?.display_name ?? '',
      myInterests: me?.interests ?? [],
      theirName: them?.display_name ?? '',
      theirInterests: them?.interests ?? [],
      venueName: venue?.name ?? '',
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  };

  // restore an existing match on mount (e.g. app relaunch) without showing the match screen
  useEffect(() => {
    supabase
      .from('matches')
      .select('id, user_a, user_b, venue_id, created_at, expires_at')
      .or(`user_a.eq.${userId},user_b.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(async ({ data }) => {
        if (!data) return;
        setMatch(await buildMatch(data as MatchRow));
        setShowMatchScreen(false);
      });
  }, [userId]);

  // matches: a DB trigger inserts a row once both sides of meet_requests exist.
  // RLS lets both participants select the row, so realtime delivers the INSERT
  // to both of us without any extra broadcast.
  useEffect(() => {
    const channel = supabase
      .channel('matches-changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'matches' },
        async (payload) => {
          const row = payload.new as MatchRow;
          if (row.user_a !== userId && row.user_b !== userId) return;
          setMatch(await buildMatch(row));
          setShowMatchScreen(true);
          setShowChat(false);
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'matches' },
        (payload) => {
          // withdrawal dissolves the match server-side; DELETE events carry only
          // the old row's id and are not RLS-filtered, so close if it's ours
          const old = payload.old as { id?: string };
          if (old.id && matchRef.current?.id === old.id) {
            setMatch(null);
            setShowMatchScreen(false);
            setShowChat(false);
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // BC-10: expired matches are hidden by RLS on the next fetch; this timer ends an open one live
  useEffect(() => {
    if (!match) return;
    const timer = setTimeout(() => {
      setMatch(null);
      setShowMatchScreen(false);
      setShowChat(false);
    }, msUntil(match.expiresAt));
    return () => clearTimeout(timer);
  }, [match]);

  const pinnedVenue = pin ? venues.find((v) => v.id === pin.venue_id) : null;

  const headThere = async (venue: Venue) => {
    setError('');
    setLoading(true);
    const { error: err } = await supabase
      .from('pins')
      .upsert({ user_id: userId, venue_id: venue.id, status: 'heading', discoverable: false });
    setLoading(false);
    if (err) {
      setError(err.message);
      return;
    }
    notifyPresenceChanged();
    setPin({ user_id: userId, venue_id: venue.id, status: 'heading', discoverable: false });
  };

  const imHere = async () => {
    if (!pin) return;
    setError('');
    setLoading(true);
    const { error: err } = await supabase
      .from('pins')
      .update({ status: 'arrived' })
      .eq('user_id', userId);
    setLoading(false);
    if (err) {
      setError(err.message);
      return;
    }
    notifyPresenceChanged();
    setPin({ ...pin, status: 'arrived' });
  };

  const leave = async () => {
    setError('');
    setLoading(true);
    const { error: err } = await supabase.from('pins').delete().eq('user_id', userId);
    setLoading(false);
    if (err) {
      setError(err.message);
      return;
    }
    notifyPresenceChanged();
    setPin(null);
    setPeopleVenue(null);
  };

  const toggleDiscoverable = async (value: boolean) => {
    if (!pin) return;
    setError('');
    const { error: err } = await supabase
      .from('pins')
      .update({ discoverable: value })
      .eq('user_id', userId);
    if (err) {
      setError(err.message);
      return;
    }
    notifyPresenceChanged();
    setPin({ ...pin, discoverable: value });
  };

  const action = selected ? pinActionFor(pin, selected.id) : 'headThere';
  const ownPinHere = action !== 'headThere';

  return (
    <View style={styles.container}>
      <MapView
        style={StyleSheet.absoluteFill}
        userInterfaceStyle="dark"
        initialRegion={{
          latitude: 33.2113,
          longitude: -87.562,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        }}
      >
        {venues.map((venue) => (
          <Marker
            key={venue.id}
            coordinate={{ latitude: venue.lat, longitude: venue.lng }}
            title={venue.name}
            pinColor={colors.accent}
            onPress={() => setSelected(venue)}
          />
        ))}
      </MapView>

      <SafeAreaView style={styles.topOverlay} edges={['top']} pointerEvents="box-none">
        <View style={styles.topBar} pointerEvents="box-none">
          {/* BC-11: plain-list fallback so check-in works even if the map won't load */}
          <Pressable style={styles.listToggle} onPress={() => setShowList(true)}>
            <Text style={styles.listToggleText}>List</Text>
          </Pressable>
          <Pressable testID="sign-out" hitSlop={8} onPress={() => supabase.auth.signOut()}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>
      </SafeAreaView>

      {showList && (
        <View style={styles.listOverlay}>
          <SafeAreaView style={styles.listSafeArea}>
            <Text style={styles.listTitle}>Venues</Text>
            {venues.map((venue) => (
              <Pressable
                key={venue.id}
                testID={`venue-row-${venue.name}`}
                style={styles.listRow}
                onPress={() => {
                  setSelected(venue);
                  setShowList(false);
                }}
              >
                <Text style={styles.listRowText}>{venue.name}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setShowList(false)}>
              <Text style={styles.closeText}>close</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      )}

      {pin && !selected && !peopleVenue && pinnedVenue && (
        <View style={styles.statusCard}>
          <View style={styles.statusIcon}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: pin.status === 'arrived' ? colors.text : colors.accent },
              ]}
            />
          </View>
          <View style={styles.statusTextWrap}>
            <Text style={styles.statusTitle}>
              {pin.status === 'arrived' ? `You're at ${pinnedVenue.name}` : `Heading to ${pinnedVenue.name}`}
            </Text>
            <Text style={styles.statusSubline}>
              {pin.discoverable ? 'Visible to people here' : 'Hidden until you check in'}
            </Text>
          </View>
          <Pressable onPress={() => setSelected(pinnedVenue)}>
            <Text style={styles.changeLink}>Change</Text>
          </Pressable>
        </View>
      )}

      {selected && !peopleVenue && (
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.venueName}>{selected.name}</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statNumberAmber}>{counts.heading}</Text>
              <Text style={styles.statLabel}>heading there</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumberWhite}>{counts.arrived}</Text>
              <Text style={styles.statLabel}>here now</Text>
            </View>
          </View>

          {ownPinHere && pin ? (
            <>
              <View style={styles.toggleRow}>
                <View style={styles.toggleTextWrap}>
                  <Text style={styles.toggleTitle}>Let people here see me</Text>
                  <Text style={styles.toggleSubline}>
                    First name and interests only. Off anytime.
                  </Text>
                </View>
                <Switch
                  testID="visibility-switch"
                  accessibilityLabel="Let people here see me"
                  value={pin.discoverable}
                  onValueChange={toggleDiscoverable}
                  trackColor={{ false: colors.border, true: colors.accent }}
                  thumbColor={colors.text}
                />
              </View>

              {action === 'imHere' ? (
                <>
                  <Pressable style={styles.button} onPress={imHere} disabled={loading}>
                    <Text style={styles.buttonText}>{loading ? '...' : "I'm here"}</Text>
                  </Pressable>
                  <Text style={styles.hint}>
                    Tap this once you've arrived so people here can see you.
                  </Text>
                </>
              ) : (
                <>
                  <View style={styles.hereRow}>
                    <Text style={styles.hereText}>You're here</Text>
                    <Pressable style={styles.secondaryButton} onPress={leave} disabled={loading}>
                      <Text style={styles.secondaryButtonText}>{loading ? '...' : 'Leave'}</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.hint}>Leaving removes your pin for everyone.</Text>
                </>
              )}

              {pin.status === 'arrived' && pin.discoverable && (
                <Pressable
                  style={styles.peoplePill}
                  onPress={() => setPeopleVenue(selected)}
                >
                  <Text style={styles.peoplePillText}>See who's open to hello</Text>
                </Pressable>
              )}
            </>
          ) : (
            <>
              <Pressable
                style={styles.button}
                onPress={() => headThere(selected)}
                disabled={loading}
              >
                <Text style={styles.buttonText}>{loading ? '...' : "I'm heading there"}</Text>
              </Pressable>
              <Text style={styles.hint}>You can only head to one place at a time.</Text>
            </>
          )}

          <Pressable onPress={() => setSelected(null)}>
            <Text style={styles.closeText}>close</Text>
          </Pressable>
        </View>
      )}

      {peopleVenue && (
        <PeopleHere
          venueId={peopleVenue.id}
          venueName={peopleVenue.name}
          userId={userId}
          refreshKey={pinsVersion}
          onClose={() => setPeopleVenue(null)}
        />
      )}

      {match && !showMatchScreen && !showChat && !selected && !peopleVenue && (
        <Pressable style={styles.chatPill} onPress={() => setShowChat(true)}>
          <Text style={styles.chatPillText}>Chat with {match.theirName}</Text>
        </Pressable>
      )}

      {match && showMatchScreen && (
        <MatchScreen
          {...match}
          onSayHi={() => {
            setShowMatchScreen(false);
            setShowChat(true);
          }}
          onDismiss={() => setShowMatchScreen(false)}
        />
      )}

      {match && showChat && (
        <ChatScreen
          matchId={match.id}
          myId={userId}
          theirName={match.theirName}
          venueName={match.venueName}
          matchCreatedAt={match.createdAt}
          expiresAt={match.expiresAt}
          onClose={() => setShowChat(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // children of an absolutely-positioned SafeAreaView must stay in normal flow to get the
  // status-bar inset; absolute children ignore padding and end up under the clock/battery
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  listToggle: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  listToggleText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  listOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    zIndex: 5,
  },
  listSafeArea: {
    flex: 1,
    paddingHorizontal: 24,
    gap: 10,
  },
  listTitle: {
    color: colors.text,
    fontSize: 28,
    fontWeight: 'bold',
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  listRow: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  listRowText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  signOutText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  statusCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 32,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusTextWrap: {
    flex: 1,
    gap: 2,
  },
  statusTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
  },
  statusSubline: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  changeLink: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    padding: 20,
    paddingBottom: 36,
    gap: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.handle,
    alignSelf: 'center',
    marginBottom: 4,
  },
  venueName: {
    color: colors.text,
    fontSize: 27,
    fontWeight: 'bold',
    letterSpacing: -0.5,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.elevated,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 4,
  },
  statNumberAmber: {
    color: colors.accent,
    fontSize: 32,
    fontWeight: 'bold',
  },
  statNumberWhite: {
    color: colors.text,
    fontSize: 32,
    fontWeight: 'bold',
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleTextWrap: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  toggleSubline: {
    color: colors.textTertiary,
    fontSize: 13,
  },
  button: {
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: 16,
    fontWeight: 'bold',
  },
  hereRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hereText: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  hint: {
    color: colors.textTertiary,
    fontSize: 12,
  },
  peoplePill: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peoplePillText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  closeText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
  chatPill: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 110,
    backgroundColor: colors.accent,
    borderRadius: 999,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatPillText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
