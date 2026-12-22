import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  MessageSquare,
  X,
  Camera,
  Image as ImageIcon,
  Plus,
  Minus,
} from 'lucide-react-native';
import {
  launchImageLibrary,
  launchCamera,
} from 'react-native-image-picker';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import { Product } from '../../hooks/use-sales-order-cache';
import { parseWaOrderText, ParsedWaLine } from '../../utils/wa-order-parser';
import { numberWithComma } from '../../utils/helpers';

interface StockSummary {
  qtyUnit1: number;
  unitName: string;
}

interface WaParsedLineCardProps {
  line: ParsedWaLine;
  colors: any;
  getProductStock: (p: Product) => StockSummary;
  getUnitName: (p: Product, lvl: number) => string;
  onToggleSelect: (id: string) => void;
  onSelectAlt: (id: string, alt: Product) => void;
  onChangeUnit: (id: string, lvl: 1 | 2 | 3) => void;
  onChangeQty: (id: string, qty: number) => void;
}

const WaParsedLineCard = React.memo(
  ({
    line,
    colors,
    getProductStock,
    getUnitName,
    onToggleSelect,
    onSelectAlt,
    onChangeUnit,
    onChangeQty,
  }: WaParsedLineCardProps) => {
    const prod = line.matchedProduct;
    const st = prod ? getProductStock(prod) : null;

    return (
      <View
        style={{
          borderRadius: 12,
          borderWidth: 1,
          borderColor: prod
            ? line.selected
              ? colors.primary + '66'
              : colors.border
            : colors.destructive + '66',
          backgroundColor: colors.card,
          padding: 12,
          gap: 8,
          marginBottom: 10,
        }}
      >
        <TouchableOpacity
          onPress={() => onToggleSelect(line.id)}
          disabled={!prod}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingVertical: 4,
          }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              borderWidth: 1.5,
              borderColor:
                prod && line.selected ? colors.primary : colors.mutedForeground,
              backgroundColor:
                prod && line.selected ? colors.primary : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {prod && line.selected && (
              <Text
                style={{
                  color: colors.primaryForeground,
                  fontSize: 13,
                  fontWeight: '900',
                }}
              >
                ✓
              </Text>
            )}
          </View>
          <Text
            style={{
              fontSize: 11,
              color: colors.mutedForeground,
              fontStyle: 'italic',
              flex: 1,
            }}
            numberOfLines={1}
          >
            "{line.rawLine}"
          </Text>
        </TouchableOpacity>

        {prod ? (
          <>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => onToggleSelect(line.id)}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '800',
                  color: colors.foreground,
                }}
              >
                {prod.name}
              </Text>
              <Text
                style={{
                  fontSize: 10,
                  color:
                    st && st.qtyUnit1 <= 0
                      ? colors.destructive
                      : colors.primary,
                  fontWeight: '700',
                  marginTop: 2,
                }}
              >
                {prod.pkey} · {prod.source} · Stok:{' '}
                {numberWithComma(Math.round((st?.qtyUnit1 || 0) * 100) / 100)}{' '}
                {st?.unitName}
              </Text>
            </TouchableOpacity>

            {line.alternatives.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {line.alternatives.map(alt => {
                  const isActive =
                    alt.pkey === prod.pkey && alt.source === prod.source;
                  return (
                    <TouchableOpacity
                      key={`${alt.pkey}_${alt.source}`}
                      onPress={() => onSelectAlt(line.id, alt)}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: isActive ? colors.primary : colors.border,
                        backgroundColor: isActive
                          ? colors.primary + '15'
                          : colors.secondary,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: isActive ? '800' : '600',
                          color: isActive ? colors.primary : colors.foreground,
                        }}
                      >
                        {alt.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
                {([1, 2, 3] as const).map(lvl => {
                  const uName = getUnitName(prod, lvl);
                  if (!uName && lvl > 1) return null;
                  const active = line.unitLevel === lvl;
                  return (
                    <TouchableOpacity
                      key={lvl}
                      onPress={() => onChangeUnit(line.id, lvl)}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 5,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active
                          ? colors.primary + '18'
                          : colors.background,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: active ? colors.primary : colors.foreground,
                        }}
                      >
                        {uName || `U${lvl}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <TouchableOpacity
                  onPress={() => onChangeQty(line.id, Math.max(1, line.qty - 1))}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: colors.secondary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Minus size={14} color={colors.foreground} />
                </TouchableOpacity>
                <TextInput
                  value={String(line.qty)}
                  keyboardType="numeric"
                  onChangeText={v => onChangeQty(line.id, parseFloat(v) || 0)}
                  style={{
                    minWidth: 52,
                    height: 34,
                    paddingVertical: 0,
                    paddingHorizontal: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    textAlign: 'center',
                    textAlignVertical: 'center',
                    includeFontPadding: false,
                    fontSize: 13,
                    fontWeight: '800',
                    color: colors.foreground,
                  }}
                />
                <TouchableOpacity
                  onPress={() => onChangeQty(line.id, line.qty + 1)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: colors.secondary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Plus size={14} color={colors.foreground} />
                </TouchableOpacity>
              </View>
            </View>
          </>
        ) : (
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: colors.destructive,
            }}
          >
            Produk tidak ditemukan — silakan cari manual di keranjang.
          </Text>
        )}
      </View>
    );
  },
);

interface WaOrderModalProps {
  visible: boolean;
  onClose: () => void;
  products: Product[];
  colors: any;
  insetsTop: number;
  insetsBottom: number;
  apiClient: any;
  getProductStock: (p: Product) => StockSummary;
  getUnitName: (p: Product, lvl: number) => string;
  onConfirmAdd: (lines: ParsedWaLine[]) => void;
}

const cleanMlKitWaNoise = (raw: string): string => {
  return raw
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => {
      if (!l || l.length < 2) return false;
      if (/^\d{1,2}[:.]\d{2}(\s?(AM|PM))?$/i.test(l)) return false;
      if (
        /^(today|yesterday|hari ini|kemarin|forwarded|diteruskan|type a message|ketik pesan|\d+%)$/i.test(
          l,
        )
      ) {
        return false;
      }
      return true;
    })
    .join('\n');
};

export const WaOrderModal = React.memo(
  ({
    visible,
    onClose,
    products,
    colors,
    insetsTop,
    insetsBottom,
    apiClient,
    getProductStock,
    getUnitName,
    onConfirmAdd,
  }: WaOrderModalProps) => {
    const [waRawText, setWaRawText] = useState('');
    const [waParsedLines, setWaParsedLines] = useState<ParsedWaLine[]>([]);
    const [isOcrLoading, setIsOcrLoading] = useState(false);
    const [ocrSource, setOcrSource] = useState<'MLKIT' | 'AI' | null>(null);
    const [lastOcrAsset, setLastOcrAsset] = useState<{
      base64: string;
      type: string;
    } | null>(null);

    const runAiOcr = useCallback(
      async (base64: string, mimeType: string) => {
        const ocrRes = await apiClient.post('api/sales_order/ocr_order', {
          image_base64: base64,
          mime_type: mimeType,
        });
        const extracted = (ocrRes.data?.text || '').trim();
        if (!extracted) {
          Alert.alert(
            'OCR Kosong',
            'Tidak ada daftar pesanan yang terbaca di gambar.',
          );
          return;
        }
        setWaRawText(extracted);
        setWaParsedLines(parseWaOrderText(extracted, products));
        setOcrSource('AI');
      },
      [apiClient, products],
    );

    const handleOcrPick = async (mode: 'library' | 'camera') => {
      try {
        const options = {
          mediaType: 'photo' as const,
          includeBase64: true,
          maxWidth: 1600,
          maxHeight: 1600,
          quality: 0.8 as const,
        };
        const res =
          mode === 'camera'
            ? await launchCamera(options)
            : await launchImageLibrary(options);

        if (res.didCancel) return;
        if (res.errorCode) {
          Alert.alert(
            'Gagal Membuka Gambar',
            res.errorMessage || res.errorCode,
          );
          return;
        }

        const asset = res.assets?.[0];
        if (!asset?.uri || !asset?.base64) {
          Alert.alert('Gagal', 'Data gambar tidak terbaca.');
          return;
        }

        setLastOcrAsset({
          base64: asset.base64,
          type: asset.type || 'image/jpeg',
        });
        setIsOcrLoading(true);
        setOcrSource(null);

        let mlMatched = false;
        try {
          const mlResult = await TextRecognition.recognize(asset.uri);
          const cleaned = cleanMlKitWaNoise(mlResult?.text || '');
          if (cleaned) {
            const parsed = parseWaOrderText(cleaned, products);
            const matchedCount = parsed.filter(
              l => l.matchedProduct !== null,
            ).length;
            if (matchedCount >= 1) {
              setWaRawText(cleaned);
              setWaParsedLines(parsed);
              setOcrSource('MLKIT');
              mlMatched = true;
            }
          }
        } catch (mlErr) {
          console.warn('ML Kit OCR fallback to AI:', mlErr);
        }

        if (!mlMatched) {
          await runAiOcr(asset.base64, asset.type || 'image/jpeg');
        }
      } catch (e: any) {
        Alert.alert(
          'Gagal OCR Gambar',
          e.response?.data?.message ||
            e.message ||
            'Pastikan koneksi internet aktif.',
        );
      } finally {
        setIsOcrLoading(false);
      }
    };

    const handleParseWaText = () => {
      if (!waRawText.trim()) {
        Alert.alert(
          'Teks Kosong',
          'Tempel pesan order WhatsApp terlebih dahulu.',
        );
        return;
      }
      setWaParsedLines(parseWaOrderText(waRawText, products));
    };

    const onToggleSelect = useCallback((id: string) => {
      setWaParsedLines(prev =>
        prev.map(x => (x.id === id ? { ...x, selected: !x.selected } : x)),
      );
    }, []);

    const onSelectAlt = useCallback((id: string, alt: Product) => {
      setWaParsedLines(prev =>
        prev.map(x =>
          x.id === id ? { ...x, matchedProduct: alt, unitLevel: 1 } : x,
        ),
      );
    }, []);

    const onChangeUnit = useCallback((id: string, lvl: 1 | 2 | 3) => {
      setWaParsedLines(prev =>
        prev.map(x => (x.id === id ? { ...x, unitLevel: lvl } : x)),
      );
    }, []);

    const onChangeQty = useCallback((id: string, qty: number) => {
      setWaParsedLines(prev =>
        prev.map(x => (x.id === id ? { ...x, qty } : x)),
      );
    }, []);

    const selectedCount = waParsedLines.filter(
      l => l.selected && l.matchedProduct && l.qty > 0,
    ).length;

    const handleConfirm = () => {
      const selected = waParsedLines.filter(
        l => l.selected && l.matchedProduct && l.qty > 0,
      );
      if (selected.length === 0) {
        Alert.alert(
          'Belum Ada Item',
          'Pilih minimal 1 item yang cocok untuk dimasukkan.',
        );
        return;
      }
      onConfirmAdd(selected);
      setWaRawText('');
      setWaParsedLines([]);
      setOcrSource(null);
      setLastOcrAsset(null);
    };

    return (
      <Modal
        visible={visible}
        animationType="slide"
        onRequestClose={onClose}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.background,
            paddingTop: insetsTop,
            paddingBottom: insetsBottom,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
              backgroundColor: colors.card,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MessageSquare size={18} color={colors.primary} />
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '800',
                  color: colors.foreground,
                }}
              >
                Tempel Order dari WhatsApp
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                padding: 6,
                borderRadius: 8,
                backgroundColor: colors.secondary,
              }}
            >
              <X size={16} color={colors.foreground} />
            </TouchableOpacity>
          </View>

          <FlatList
            data={waParsedLines}
            keyExtractor={item => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16 }}
            initialNumToRender={10}
            windowSize={5}
            ListHeaderComponent={
              <View style={{ gap: 12, marginBottom: 12 }}>
                <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                  Copy chat WhatsApp atau scan gambar/screenshot order (OCR):
                </Text>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => handleOcrPick('library')}
                    disabled={isOcrLoading}
                    activeOpacity={0.8}
                    style={{
                      flex: 1,
                      height: 40,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.primary + '55',
                      backgroundColor: colors.primary + '12',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {isOcrLoading ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <ImageIcon size={15} color={colors.primary} />
                    )}
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '800',
                        color: colors.primary,
                      }}
                    >
                      {isOcrLoading ? 'Membaca OCR...' : 'Screenshot / Galeri'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleOcrPick('camera')}
                    disabled={isOcrLoading}
                    activeOpacity={0.8}
                    style={{
                      flex: 1,
                      height: 40,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.card,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <Camera size={15} color={colors.foreground} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '800',
                        color: colors.foreground,
                      }}
                    >
                      Foto Kamera
                    </Text>
                  </TouchableOpacity>
                </View>

                {ocrSource && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      backgroundColor: colors.secondary,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color:
                          ocrSource === 'MLKIT'
                            ? colors.primary
                            : colors.foreground,
                      }}
                    >
                      {ocrSource === 'MLKIT'
                        ? '✓ OCR Lokal di HP (0 Token AI)'
                        : '✓ OCR AI (Tulisan Tangan / Nota)'}
                    </Text>
                    {ocrSource === 'MLKIT' && lastOcrAsset && (
                      <TouchableOpacity
                        disabled={isOcrLoading}
                        onPress={async () => {
                          setIsOcrLoading(true);
                          try {
                            await runAiOcr(
                              lastOcrAsset.base64,
                              lastOcrAsset.type,
                            );
                          } catch (e: any) {
                            Alert.alert(
                              'Gagal OCR AI',
                              e.response?.data?.message || e.message,
                            );
                          } finally {
                            setIsOcrLoading(false);
                          }
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '800',
                            color: colors.primary,
                          }}
                        >
                          Baca ulang pakai AI
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                <TextInput
                  multiline
                  numberOfLines={5}
                  value={waRawText}
                  onChangeText={setWaRawText}
                  placeholder={
                    'Contoh:\nMinyak Bimoli 2L 3 dus\nGula Pasir 5 kg\nTerigu Segitiga 2 zak'
                  }
                  placeholderTextColor={colors.mutedForeground}
                  textAlignVertical="top"
                  style={{
                    minHeight: 110,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    padding: 12,
                    fontSize: 13,
                    color: colors.foreground,
                  }}
                />

                <TouchableOpacity
                  onPress={handleParseWaText}
                  activeOpacity={0.8}
                  style={{
                    height: 42,
                    borderRadius: 12,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      color: colors.primaryForeground,
                      fontWeight: '800',
                      fontSize: 13,
                    }}
                  >
                    Proses & Cocokkan Produk
                  </Text>
                </TouchableOpacity>

                {waParsedLines.length > 0 && (
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: colors.foreground,
                      marginTop: 4,
                    }}
                  >
                    Hasil Deteksi ({selectedCount}/{waParsedLines.length} siap
                    masuk keranjang)
                  </Text>
                )}
              </View>
            }
            renderItem={({ item }) => (
              <WaParsedLineCard
                line={item}
                colors={colors}
                getProductStock={getProductStock}
                getUnitName={getUnitName}
                onToggleSelect={onToggleSelect}
                onSelectAlt={onSelectAlt}
                onChangeUnit={onChangeUnit}
                onChangeQty={onChangeQty}
              />
            )}
          />

          {selectedCount > 0 && (
            <View
              style={{
                padding: 16,
                borderTopWidth: 1,
                borderTopColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <TouchableOpacity
                onPress={handleConfirm}
                activeOpacity={0.85}
                style={{
                  height: 46,
                  borderRadius: 12,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    color: colors.primaryForeground,
                    fontWeight: '900',
                    fontSize: 14,
                  }}
                >
                  Masukkan ke Keranjang ({selectedCount} item)
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
    );
  },
);
