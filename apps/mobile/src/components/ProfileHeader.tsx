import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyProfile } from '@finalmeal/api';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { PrimaryButton } from './PrimaryButton';

interface StatProps {
  n: number;
  label: string;
  /** Makes the stat a link. */
  onPress?: () => void;
}

function Stat({ n, label, onPress }: StatProps) {
  const text = (
    <Text style={styles.stat}>
      <Text style={styles.statNumber}>{n}</Text>
      {` ${label}`}
    </Text>
  );
  if (!onPress) return text;
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8}>
      {text}
    </Pressable>
  );
}

interface ProfileHeaderProps {
  profile: MyProfile;
  /** The number of picks on screen. It stands in for the profile's own count, which can lag behind a change. */
  dishes?: number;
  onEdit: () => void;
  /** Opens the Share hub; the `Share a list` button shows only when it is given. */
  onShare?: () => void;
  /** Opens the followers list. */
  onOpenFollowers?: () => void;
  /** Opens the following list. */
  onOpenFollowing?: () => void;
}

/** Avatar, name, home city, bio, follower stats and Edit profile. */
export function ProfileHeader({
  profile,
  dishes,
  onEdit,
  onShare,
  onOpenFollowers,
  onOpenFollowing,
}: ProfileHeaderProps) {
  const { counts } = profile;
  const dishCount = dishes ?? counts.dishes;
  const city = profile.showHomeCity ? profile.homeCity : null;
  return (
    <View style={styles.wrap}>
      <View style={styles.identity}>
        <Avatar uri={profile.avatarUrl} name={profile.displayName} size={80} />
        <View style={styles.text}>
          <Text style={styles.name} accessibilityRole="header">
            {profile.displayName}
          </Text>
          {city ? (
            <View style={styles.city} testID="home-city">
              <Icon name="pin" size={13} color={colors.smoke} />
              <Text style={styles.cityText}>{city.label}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
      <View style={styles.stats}>
        <Stat
          n={counts.followers}
          label={counts.followers === 1 ? 'follower' : 'followers'}
          onPress={onOpenFollowers}
        />
        <Stat n={counts.following} label="following" onPress={onOpenFollowing} />
        <Stat n={dishCount} label={dishCount === 1 ? 'dish' : 'dishes'} />
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <PrimaryButton label="Edit profile" variant="ghost" size="compact" onPress={onEdit} />
        </View>
        {onShare ? (
          <View style={styles.action}>
            <PrimaryButton
              label="Share a list"
              size="compact"
              icon={<Icon name="share" size={16} color={colors.white} />}
              onPress={onShare}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  text: { flex: 1, gap: 4 },
  name: { fontFamily: fontFamily.serif, fontSize: 28, lineHeight: 28 * 1.1, color: colors.bone },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cityText: { flexShrink: 1, fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  bio: {
    fontFamily: fontFamily.serifItalic,
    fontSize: 16,
    lineHeight: 16 * 1.4,
    color: colors.honorable,
  },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1 },
  stats: { flexDirection: 'row', gap: 18 },
  stat: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  statNumber: { fontFamily: fontFamily.uiBold, color: colors.bone },
});
