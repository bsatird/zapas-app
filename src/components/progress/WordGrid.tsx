// One square per word: an SVG with one path per status, however many words the level has.
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { gridLayout, type GridCell } from '../../progress/grid';
import { useTheme } from '../../theme/useTheme';
import { STATUS_COLOR } from './shared';

const STATUSES = ['known', 'learning', 'new'] as const;

type Props = { known: number; learning: number; fresh: number; cell: GridCell };

export function WordGrid({ known, learning, fresh, cell }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const layout = useMemo(
    () => gridLayout({ known, learning, new: fresh }, width, cell),
    [known, learning, fresh, width, cell],
  );
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {layout.height > 0 && (
        <Svg width={layout.width} height={layout.height}>
          {STATUSES.map(
            (status) =>
              layout.paths[status] !== '' && (
                <Path key={status} d={layout.paths[status]} fill={colors[STATUS_COLOR[status]]} />
              ),
          )}
        </Svg>
      )}
    </View>
  );
}
