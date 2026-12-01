import { render } from '@testing-library/react-native';
import VenueMap, { Marker } from '@/components/VenueMap.web';

describe('VenueMap (web stub)', () => {
  it('renders a placeholder instead of a native map, and markers render nothing', async () => {
    const { toJSON } = await render(
      <VenueMap style={{ flex: 1 }}>
        <Marker title="Rounders" />
      </VenueMap>
    );
    expect(toJSON()).toMatchObject({ type: 'View', props: { style: { flex: 1 } } });
    expect(Marker({ title: 'Rounders' })).toBeNull();
  });
});
