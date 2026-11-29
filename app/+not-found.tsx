import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/src/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Missing', headerShown: false }} />
      <View style={styles.container}>
        <Text style={styles.title}>That screen is not here.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Back to today</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    padding: 24,
    gap: 12,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.text,
  },
  link: {
    paddingVertical: 8,
  },
  linkText: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.ember,
  },
});
