import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ICX_COLORS } from '@icx/ui-core';
import {
  executeResumableStudioUpload,
  type PickedStudioAsset,
  type StudioUploadType,
} from '../../lib/tusMobileUploader';
import { StudioBadge, StudioButton } from '../common/StudioPrimitives';

interface MobileUploadQueueItem {
  id: string;
  asset: PickedStudioAsset;
  uploadUrl: string | null;
  bytesUploaded: number;
  progress: number;
  status: 'queued' | 'uploading' | 'paused' | 'completed' | 'error';
  errorMessage?: string;
  photoId?: string;
}

interface MobileTusUploaderCardProps {
  uploadType: StudioUploadType;
  targetId: string;
  photoId?: string;
  maxFiles?: number;
  buttonLabel?: string;
  onUploadComplete?: (photoIds: string[]) => void;
}

export function MobileTusUploaderCard({
  uploadType,
  targetId,
  photoId,
  maxFiles = 50,
  buttonLabel = 'Select Photos to Upload',
  onUploadComplete,
}: MobileTusUploaderCardProps) {
  const [items, setItems] = useState<MobileUploadQueueItem[]>([]);
  const pausedRef = useRef<Record<string, boolean>>({});

  function patchItem(id: string, update: Partial<MobileUploadQueueItem>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...update } : it)));
  }

  async function pickStudioImages() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: maxFiles > 1,
      selectionLimit: Math.max(1, maxFiles - items.length),
      quality: 1,
    });

    if (result.canceled || !result.assets?.length) {
      return;
    }

    const queued: MobileUploadQueueItem[] = result.assets.map((a, idx) => {
      const ext = a.fileName?.split('.').pop() || 'jpg';
      return {
        id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        asset: {
          uri: a.uri,
          fileName: a.fileName || `icx_frame_${idx + 1}.${ext}`,
          mimeType: a.mimeType || 'image/jpeg',
          fileSize: a.fileSize ?? 0,
          webFile: (a as unknown as { file?: File }).file,
        },
        uploadUrl: null,
        bytesUploaded: 0,
        progress: 0,
        status: 'queued',
      };
    });

    setItems((prev) => [...prev, ...queued]);

    for (const item of queued) {
      void runUploadItem(item);
    }
  }

  async function runUploadItem(item: MobileUploadQueueItem) {
    pausedRef.current[item.id] = false;
    patchItem(item.id, { status: 'uploading', errorMessage: undefined });

    try {
      const res = await executeResumableStudioUpload({
        asset: item.asset,
        uploadType,
        targetId,
        photoId,
        existingUploadUrl: item.uploadUrl,
        callbacks: {
          shouldPause: () => Boolean(pausedRef.current[item.id]),
          onProgress: (bytesUploaded, totalBytes, pct) => {
            patchItem(item.id, {
              bytesUploaded,
              progress: pct,
              asset: { ...item.asset, fileSize: totalBytes },
            });
          },
        },
      });

      if (res.status === 'paused') {
        patchItem(item.id, {
          status: 'paused',
          uploadUrl: res.uploadUrl,
          bytesUploaded: res.bytesUploaded,
        });
        return;
      }

      patchItem(item.id, {
        status: 'completed',
        uploadUrl: null,
        progress: 100,
        bytesUploaded: res.bytesUploaded,
        photoId: res.photoId,
      });

      if (onUploadComplete && res.photoId) {
        onUploadComplete([res.photoId]);
      }
    } catch (error) {
      patchItem(item.id, {
        status: 'error',
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Transfer interrupted. Tap Resume to continue from last byte.',
      });
    }
  }

  function handlePauseOrResume(item: MobileUploadQueueItem) {
    if (item.status === 'uploading') {
      pausedRef.current[item.id] = true;
      patchItem(item.id, { status: 'paused' });
    } else if (item.status === 'paused' || item.status === 'error') {
      void runUploadItem(item);
    }
  }

  return (
    <View style={styles.container}>
      <Pressable onPress={() => void pickStudioImages()} style={styles.dropzone}>
        <View style={styles.iconCircle}>
          <Text style={styles.iconArrow}>↑</Text>
        </View>
        <Text style={styles.dropTitle}>{buttonLabel}</Text>
        <Text style={styles.dropSub}>
          JPG, PNG, HEIC, TIFF &amp; WebP • Up to 50 MB per photo
        </Text>
      </Pressable>

      {items.map((item) => (
        <View key={item.id} style={styles.queueCard}>
          <View style={styles.queueRow}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text numberOfLines={1} style={styles.fileName}>
                {item.asset.fileName}
              </Text>
              <Text style={styles.fileMeta}>
                {(item.bytesUploaded / (1024 * 1024)).toFixed(2)} MB /{' '}
                {item.asset.fileSize > 0
                  ? `${(item.asset.fileSize / (1024 * 1024)).toFixed(2)} MB`
                  : '...'}{' '}
                ({item.progress}%)
              </Text>
            </View>

            {item.status === 'uploading' ? (
              <StudioButton
                label="Pause"
                variant="outline"
                small
                onPress={() => handlePauseOrResume(item)}
              />
            ) : null}

            {item.status === 'paused' || item.status === 'error' ? (
              <StudioButton
                label={`Resume (${item.progress}%)`}
                variant="primary"
                small
                onPress={() => handlePauseOrResume(item)}
              />
            ) : null}

            {item.status === 'completed' ? (
              <StudioBadge label="Protected" tone="success" />
            ) : null}
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${item.progress}%` },
                item.status === 'error' && { backgroundColor: '#DC2626' },
                item.status === 'completed' && { backgroundColor: '#059669' },
              ]}
            />
          </View>

          {item.errorMessage ? (
            <Text style={styles.errorText}>{item.errorMessage}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  dropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#A1A1AA',
    backgroundColor: '#FAFAFA',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ICX_COLORS.warmSand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  iconArrow: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },
  dropTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    textAlign: 'center',
  },
  dropSub: {
    fontSize: 11,
    color: ICX_COLORS.sandMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  queueCard: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fileName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: ICX_COLORS.warmSand,
  },
  fileMeta: {
    fontSize: 11,
    color: ICX_COLORS.sandMuted,
    marginTop: 2,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#F4F4F5',
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: {
    height: '100%',
    backgroundColor: ICX_COLORS.warmSand,
  },
  errorText: {
    fontSize: 11,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: 6,
  },
});
