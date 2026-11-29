import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/src/components/Button';
import { Screen } from '@/src/components/Screen';
import { APP_NAME } from '@/src/config';
import { colors, fonts } from '@/src/theme';

export function LoadingScreen() {
  return (
    <Screen>
      <View style={styles.center}>
        <Text style={styles.eyebrow}>{APP_NAME}</Text>
        <Text style={styles.body}>Opening your fasts…</Text>
      </View>
    </Screen>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Screen>
      <View style={styles.center}>
        <Text style={styles.eyebrow}>{APP_NAME}</Text>
        <Text style={styles.title}>The fast log could not be opened.</Text>
        <Text style={styles.body}>{message}</Text>
        <Button label="Try again" onPress={onRetry} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: colors.ember,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
    textAlign: 'center',
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.muted,
    textAlign: 'center',
  },
});
