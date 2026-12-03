import QRCode from 'qrcode';
import { StyleSheet, View } from 'react-native';

interface QrMatrixViewProps {
  readonly value: string;
  readonly cellSize?: number;
}

export function QrMatrixView({ value, cellSize = 6 }: QrMatrixViewProps) {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const rows: number[] = [];
  for (let r = 0; r < size; r += 1) {
    rows.push(r);
  }

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Invite QR code for ${value}`}
      style={styles.qrFrame}
    >
      {rows.map((r) => (
        <View key={`qr-row-${r}`} style={styles.qrRow}>
          {rows.map((c) => {
            const isDark = Boolean(data[r * size + c]);
            return (
              <View
                key={`qr-cell-${r}-${c}`}
                style={{
                  width: cellSize,
                  height: cellSize,
                  backgroundColor: isDark ? '#0F1215' : '#FFFFFF',
                }}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    alignSelf: 'center',
  },
  qrRow: {
    flexDirection: 'row',
  },
});
