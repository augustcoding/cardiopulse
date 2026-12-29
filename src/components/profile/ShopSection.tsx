import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, IconBadge, Pill } from '@/components/ui';
import { COSMETIC_ITEMS, COSMETIC_MAP } from '@/data/shop';
import { MAX_FREEZES, STREAK_FREEZE_COST } from '@/engine/streaks';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { formatNumber } from '@/utils/format';
import { haptics } from '@/utils/haptics';

/** Coin Shop: streak freezes and cosmetic profile badges. */
export function ShopSection(): React.JSX.Element {
  const { colors } = useTheme();

  const coins = useAppStore((s) => s.coins);
  const freezes = useAppStore((s) => s.streak.freezes);
  const owned = useAppStore((s) => s.ownedCosmetics);
  const equipped = useAppStore((s) => s.equippedBadge);
  const buyFreeze = useAppStore((s) => s.buyStreakFreeze);
  const buyCosmetic = useAppStore((s) => s.buyCosmetic);
  const equipBadge = useAppStore((s) => s.equipBadge);

  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const handleBuyFreeze = (): void => {
    const res = buyFreeze();
    if (res.ok) {
      haptics.success();
      setMessage({ text: `Streak Freeze purchased — you now hold ${Math.min(MAX_FREEZES, freezes + 1)}.`, ok: true });
    } else {
      haptics.warning();
      setMessage({ text: res.reason ?? 'Purchase failed.', ok: false });
    }
  };

  const handleBuyCosmetic = (id: string, name: string): void => {
    const res = buyCosmetic(id);
    if (res.ok) {
      haptics.success();
      setMessage({ text: `${name} unlocked and equipped.`, ok: true });
    } else {
      haptics.warning();
      setMessage({ text: res.reason ?? 'Purchase failed.', ok: false });
    }
  };

  const freezeMaxed = freezes >= MAX_FREEZES;
  const canAffordFreeze = coins >= STREAK_FREEZE_COST;

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <IconBadge name="cash" color={colors.gold} soft={colors.goldSoft} size={40} iconSize={20} />
          <View style={{ marginLeft: spacing.md }}>
            <AppText variant="label" color={colors.textSecondary}>
              Your balance
            </AppText>
            <AppText variant="subheading">{formatNumber(coins)} coins</AppText>
          </View>
        </View>
        <AppText variant="caption" color={colors.textSecondary} style={{ maxWidth: 130 }} align="right">
          Earn coins by completing cases and climbing the weekly league.
        </AppText>
      </Card>

      {message ? (
        <Card
          style={{
            backgroundColor: message.ok ? colors.successSoft : colors.warningSoft,
            borderColor: 'transparent',
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: spacing.sm + 2,
          }}
        >
          <Ionicons name={message.ok ? 'checkmark-circle' : 'information-circle'} size={18} color={message.ok ? colors.success : colors.warning} />
          <AppText variant="smallStrong" color={message.ok ? colors.successText : colors.warningText} style={{ flex: 1, marginLeft: spacing.sm }}>
            {message.text}
          </AppText>
        </Card>
      ) : null}

      {/* Streak Freeze */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBadge name="snow" color={colors.info} soft={colors.infoSoft} size={44} iconSize={22} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <AppText variant="subheading">Streak Freeze</AppText>
              <Pill label={`${freezes}/${MAX_FREEZES} held`} tone={freezeMaxed ? 'success' : 'info'} icon="snow-outline" />
            </View>
            <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 3 }}>
              Automatically protects your streak when you miss a day. One freeze covers one missed day — no need to activate it.
            </AppText>
          </View>
        </View>
        <Button
          label={freezeMaxed ? `Maximum held (${MAX_FREEZES})` : canAffordFreeze ? `Buy Streak Freeze · ${STREAK_FREEZE_COST} coins` : `Need ${STREAK_FREEZE_COST - coins} more coins`}
          icon="add-circle-outline"
          variant="primary"
          size="sm"
          onPress={handleBuyFreeze}
          disabled={freezeMaxed || !canAffordFreeze}
          haptic={false}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      {/* Cosmetics */}
      <AppText variant="label" color={colors.textSecondary}>
        Profile badges (cosmetic)
      </AppText>
      <View style={styles.grid}>
        {COSMETIC_ITEMS.map((item) => {
          const isOwned = owned.includes(item.id);
          const isEquipped = equipped === item.id;
          const canAfford = coins >= item.price;
          return (
            <Card key={item.id} padded={false} style={{ width: '48.4%', padding: spacing.md, borderColor: isEquipped ? item.color : colors.border, borderWidth: isEquipped ? 1.5 : StyleSheet.hairlineWidth }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <IconBadge name={item.icon} color={item.color} soft={item.soft} size={40} iconSize={20} />
                {isEquipped ? <Pill label="Equipped" color={item.color} soft={item.soft} /> : isOwned ? <Pill label="Owned" tone="neutral" /> : null}
              </View>
              <AppText variant="smallStrong" style={{ marginTop: spacing.sm }} numberOfLines={1}>
                {item.name}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }} numberOfLines={3}>
                {item.description}
              </AppText>
              <View style={{ marginTop: spacing.sm }}>
                {!isOwned ? (
                  <Button
                    label={canAfford ? `${item.price} coins` : `Need ${item.price - coins}`}
                    icon="cash-outline"
                    size="sm"
                    variant="secondary"
                    disabled={!canAfford}
                    haptic={false}
                    onPress={() => handleBuyCosmetic(item.id, item.name)}
                  />
                ) : isEquipped ? (
                  <Button
                    label="Unequip"
                    size="sm"
                    variant="outline"
                    haptic={false}
                    onPress={() => {
                      haptics.tap();
                      equipBadge(null);
                    }}
                  />
                ) : (
                  <Button
                    label="Equip"
                    size="sm"
                    variant="outline"
                    haptic={false}
                    onPress={() => {
                      haptics.tap();
                      equipBadge(item.id);
                      setMessage({ text: `${item.name} equipped.`, ok: true });
                    }}
                  />
                )}
              </View>
            </Card>
          );
        })}
      </View>
      {equipped && COSMETIC_MAP[equipped] ? (
        <AppText variant="caption" color={colors.textMuted}>
          Your badge appears next to your name at the top of your Profile.
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
