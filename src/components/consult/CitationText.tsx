import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fontSize, fontWeight, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';

interface CitationTextProps {
  text: string;
  maxCitation: number;
  onPressCitation: (index: number) => void;
}

type InlineToken =
  | { kind: 'text'; value: string; bold: boolean }
  | { kind: 'citation'; index: number };

function tokenizeInline(line: string, maxCitation: number): InlineToken[] {
  const tokens: InlineToken[] = [];
  const boldParts = line.split(/(\*\*[^*]+\*\*)/g);

  for (const part of boldParts) {
    if (!part) continue;
    const isBold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    const content = isBold ? part.slice(2, -2) : part;

    const citeParts = content.split(/(\[\d+(?:\s*,\s*\d+)*\])/g);
    for (const cp of citeParts) {
      if (!cp) continue;
      const match = cp.match(/^\[(\d+(?:\s*,\s*\d+)*)\]$/);
      if (match) {
        const nums = (match[1] ?? '')
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((idx) => Number.isInteger(idx) && idx >= 1 && idx <= maxCitation);
        if (nums.length > 0) {
          for (const idx of nums) {
            tokens.push({ kind: 'citation', index: idx });
          }
          continue;
        }
      }
      tokens.push({ kind: 'text', value: cp, bold: isBold });
    }
  }
  return tokens;
}

/**
 * Renders Vera Health–style scannable clinical prose (headings, bold callouts,
 * bullet lists) with interactive inline citation markers like [1] [2].
 */
export function CitationText({ text, maxCitation, onPressCitation }: CitationTextProps): React.JSX.Element {
  const { colors } = useTheme();
  const lines = text.split('\n');

  const renderInline = (content: string, keyPrefix: string): React.ReactNode[] => {
    const tokens = tokenizeInline(content, maxCitation);
    return tokens.map((tok, i) => {
      if (tok.kind === 'citation') {
        return (
          <Text
            key={`${keyPrefix}-c-${i}`}
            onPress={() => {
              haptics.tap();
              onPressCitation(tok.index);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Open source citation ${tok.index}`}
            style={{
              color: colors.primarySoftText,
              backgroundColor: colors.primarySoft,
              fontWeight: fontWeight.bold,
              fontSize: fontSize.xs,
            }}
          >
            {` [${tok.index}] `}
          </Text>
        );
      }
      return (
        <Text
          key={`${keyPrefix}-t-${i}`}
          style={tok.bold ? { fontWeight: fontWeight.bold, color: colors.text } : undefined}
        >
          {tok.value}
        </Text>
      );
    });
  };

  return (
    <View style={{ gap: 6 }}>
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (trimmed.length === 0) {
          return <View key={`sp-${idx}`} style={{ height: 2 }} />;
        }

        // Heading line: ### Heading or standalone **Heading**
        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        const boldHeadingMatch =
          !headingMatch && trimmed.startsWith('**') && trimmed.endsWith('**') && !trimmed.slice(2, -2).includes('**')
            ? trimmed.slice(2, -2)
            : null;

        if (headingMatch || boldHeadingMatch) {
          const headingText = (headingMatch?.[1] ?? boldHeadingMatch ?? '').replace(/\*\*/g, '');
          return (
            <Text
              key={`h-${idx}`}
              style={[
                styles.heading,
                { color: colors.text, marginTop: idx === 0 ? 0 : spacing.xs },
              ]}
            >
              {renderInline(headingText, `h-${idx}`)}
            </Text>
          );
        }

        // Bullet line
        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <View key={`b-${idx}`} style={styles.bulletRow}>
              <View style={[styles.bulletDot, { backgroundColor: colors.primary }]} />
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>
                {renderInline(bulletMatch[1] ?? '', `b-${idx}`)}
              </Text>
            </View>
          );
        }

        // Numbered list line
        const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numMatch) {
          return (
            <View key={`n-${idx}`} style={styles.bulletRow}>
              <Text style={[styles.numMarker, { color: colors.primary }]}>{numMatch[1]}.</Text>
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>
                {renderInline(numMatch[2] ?? '', `n-${idx}`)}
              </Text>
            </View>
          );
        }

        return (
          <Text key={`p-${idx}`} style={[styles.body, { color: colors.text }]}>
            {renderInline(trimmed, `p-${idx}`)}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: fontSize.md,
    lineHeight: 22,
    fontWeight: fontWeight.bold,
    letterSpacing: -0.1,
  },
  body: {
    fontSize: fontSize.sm + 1,
    lineHeight: 21,
    fontWeight: fontWeight.regular,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingLeft: 2,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 8,
  },
  numMarker: {
    fontSize: fontSize.sm,
    lineHeight: 21,
    fontWeight: fontWeight.bold,
    minWidth: 18,
  },
});
