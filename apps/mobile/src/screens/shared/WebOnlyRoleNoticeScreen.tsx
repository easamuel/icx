import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { ICX_COLORS } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import {
  StudioBadge,
  StudioButton,
  StudioCard,
} from '../../components/common/StudioPrimitives';
import { STUDIO_ENV } from '../../config/env';
import { useAuth } from '../../state/AuthContext';

export function WebOnlyRoleNoticeScreen() {
  const { user, signOut } = useAuth();
  const targetPath = user?.role === 'admin' ? '/admin' : '/workspace/editor';
  const webPortalUrl = `${STUDIO_ENV.webBaseUrl}${targetPath}`;

  return (
    <View style={styles.root}>
      <View style={styles.headerBar}>
        <IcxLogoMobile variant="light" />
      </View>

      <View style={styles.body}>
        <StudioCard style={{ width: '100%' }}>
          <StudioBadge label={`ROLE: ${user?.role || 'STAFF'}`} tone="dark" />
          <Text style={styles.title}>Open on Desktop Web</Text>
          <Text style={styles.desc}>
            Hi {user?.full_name}, editor and admin workspaces are available on the ICX
            Studios web portal so you have full access to large-screen retouching and
            management tools.
          </Text>

          <View style={styles.urlBox}>
            <Text style={styles.urlLabel}>WEB PORTAL</Text>
            <Text selectable style={styles.urlValue}>
              {webPortalUrl}
            </Text>
          </View>

          <StudioButton
            label="Open icxora.com"
            onPress={() => void Linking.openURL(webPortalUrl)}
            style={{ marginTop: 14 }}
          />
          <StudioButton
            label="Sign Out"
            variant="outline"
            onPress={() => void signOut()}
            style={{ marginTop: 10 }}
          />
        </StudioCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ICX_COLORS.deepSlate,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: '#09090B',
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    marginTop: 12,
  },
  desc: {
    fontSize: 13,
    color: ICX_COLORS.sandMuted,
    lineHeight: 19,
    marginTop: 6,
  },
  urlBox: {
    backgroundColor: '#F4F4F5',
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
  },
  urlLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 1,
  },
  urlValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#09090B',
    marginTop: 3,
  },
});
