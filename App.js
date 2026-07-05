import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  StatusBar as NativeStatusBar,
  Text,
  TextInput,
  View,
} from 'react-native';

const HISTORY_KEY = 'cotizador-mancha:history';
const QUOTES_DIR = `${FileSystem.documentDirectory}cotizaciones/`;

const emptyProduct = {
  ubicacion: '',
  referencia: '',
  precio: '',
  unidades: '1',
};

const initialForm = {
  tipoPrecio: 'publico',
  ganancia: '',
  cliente: '',
  tiempoEntrega: '',
  incluirInstalacion: false,
  valorInstalacion: '',
  incluirDescuento: false,
  descuento: '',
  incluirIva: true,
  productos: [{ ...emptyProduct }],
};

const parseNumber = value => {
  const parsed = Number.parseFloat(String(value || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatNumber = value =>
  Number(value || 0).toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });

const money = value => `$${formatNumber(Math.round(value || 0))}`;

const formatCurrencyInput = value => {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return '';
  return `$${formatNumber(Number.parseInt(digits, 10))}`;
};

const cleanFileName = value =>
  String(value || 'cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'cliente';

const fileStamp = () => {
  const date = new Date();
  return [
    String(date.getDate()).padStart(2, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    date.getFullYear(),
    String(date.getHours()).padStart(2, '0'),
    String(date.getMinutes()).padStart(2, '0'),
  ].join('');
};

const getTotals = form => {
  const ganancia = parseNumber(form.ganancia);
  const descuento = form.incluirDescuento ? parseNumber(form.descuento) : 0;

  const productos = form.productos.map(producto => {
    const precioBase = parseNumber(producto.precio);
    const precioUnitario =
      form.tipoPrecio === 'distribuidor'
        ? precioBase + precioBase * (ganancia / 100)
        : precioBase;
    const unidades = Math.max(0, Number.parseInt(producto.unidades, 10) || 0);

    return {
      ...producto,
      precioUnitario: Math.round(precioUnitario),
      unidades,
      total: Math.round(precioUnitario * unidades),
    };
  });

  const subtotalBruto = productos.reduce((sum, item) => sum + item.total, 0);
  const descuentoAplicado = Math.round(subtotalBruto * (descuento / 100));
  const subtotal = subtotalBruto - descuentoAplicado;
  const iva = form.incluirIva ? Math.round(subtotal * 0.19) : 0;
  const instalacion = form.incluirInstalacion ? parseNumber(form.valorInstalacion) : 0;

  return {
    productos,
    descuento,
    descuentoAplicado,
    subtotal,
    iva,
    instalacion,
    total: subtotal + iva + instalacion,
  };
};

const getQuoteHtml = (form, totals) => {
  const fecha = new Date().toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const grouped = totals.productos.reduce((groups, product) => {
    const key = product.ubicacion.trim() || 'Sin ubicacion';
    groups[key] = groups[key] || [];
    groups[key].push(product);
    return groups;
  }, {});

  const productsHtml = Object.entries(grouped)
    .map(
      ([ubicacion, products]) => `
        <div class="location">
          <h3>${ubicacion.toUpperCase()}</h3>
          ${products
            .map(
              product => `
                <div class="item">
                  <p>Ref. ${product.referencia || 'Sin referencia'} - ${product.unidades} unidad(es)</p>
                  <p>Valor: ${money(product.total)}</p>
                </div>
              `
            )
            .join('')}
        </div>
      `
    )
    .join('');

  return `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <style>
          @page {
            size: Letter portrait;
            margin: 1in 1in 1in 0.99in;
          }
          html,
          body {
            margin: 0;
            padding: 0;
          }
          body {
            color: #202124;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 12pt;
          }
          p {
            font-size: 12pt;
            line-height: 1.15;
            margin: 0 0 56.3pt -0.01in;
            padding: 0;
            text-indent: 0;
          }
          h2 { font-size: 12pt; margin: 0 0 56.3pt -0.01in; }
          h3 { font-size: 12pt; margin: 0 0 10pt -0.01in; }
          .intro { margin-bottom: 28.15pt; }
          .location {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .item {
            break-inside: avoid;
            margin: 0 0 12pt 0.25in;
            page-break-inside: avoid;
          }
          .item p { margin: 0 0 3pt 0; }
          .totals { margin-top: 28.15pt; }
          .totals {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .totals p { margin-bottom: 6pt; }
          .total { font-weight: bold; font-size: 15px; }
          .terms {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .payment { margin-top: 28.15pt; margin-bottom: 6pt; }
          .delivery { margin-bottom: 0; }
          .signature {
            break-inside: avoid;
            margin-top: 56.3pt;
            page-break-inside: avoid;
          }
          .signature p { margin-bottom: 28.15pt; }
        </style>
      </head>
      <body>
        <p>Cali, ${fecha}</p>
        <h2>Cliente: ${(form.cliente || '').toUpperCase()}</h2>
        <p class="intro">A continuacion le presento la cotizacion solicitada por usted:</p>
        <div class="products">${productsHtml}</div>
        <div class="totals">
          ${totals.descuentoAplicado > 0 ? `<p>Descuento (${totals.descuento}%): ${money(totals.descuentoAplicado)}</p>` : ''}
          <p>Subtotal: ${money(totals.subtotal)}</p>
          ${form.incluirIva ? `<p>IVA (19%): ${money(totals.iva)}</p>` : ''}
          ${totals.instalacion > 0 ? `<p>Valor instalacion: ${money(totals.instalacion)}</p>` : ''}
          <p class="total">Total: ${money(totals.total)}</p>
        </div>
        <div class="terms">
          <p class="payment">Forma de pago: 60% anticipo y el saldo contraentrega.</p>
          <p class="delivery">Tiempo de entrega: ${form.tiempoEntrega || '0'} dias habiles.</p>
        </div>
        <div class="signature">
          <p>Cordialmente,</p>
          <p><strong>Luz Angela Palomino Jimenez</strong></p>
        </div>
      </body>
    </html>
  `;
};

export default function App() {
  const [tab, setTab] = useState('nueva');
  const [form, setForm] = useState(initialForm);
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => getTotals(form), [form]);

  useEffect(() => {
    AsyncStorage.getItem(HISTORY_KEY).then(value => {
      if (value) setHistory(JSON.parse(value));
    });
  }, []);

  const persistHistory = async nextHistory => {
    setHistory(nextHistory);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
  };

  const updateForm = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const updateProduct = (index, key, value) => {
    setForm(current => ({
      ...current,
      productos: current.productos.map((product, currentIndex) =>
        currentIndex === index ? { ...product, [key]: value } : product
      ),
    }));
  };

  const addProduct = () => {
    setForm(current => ({
      ...current,
      productos: [...current.productos, { ...emptyProduct }],
    }));
  };

  const removeProduct = index => {
    setForm(current => ({
      ...current,
      productos:
        current.productos.length === 1
          ? current.productos
          : current.productos.filter((_, currentIndex) => currentIndex !== index),
    }));
  };

  const validate = () => {
    if (!form.cliente.trim()) return 'Escribe el nombre del cliente.';
    if (!form.tiempoEntrega.trim()) return 'Escribe el tiempo de entrega.';
    if (form.tipoPrecio === 'distribuidor' && parseNumber(form.ganancia) <= 0) {
      return 'Escribe el porcentaje de utilidad.';
    }
    if (totals.productos.some(product => !product.referencia.trim())) {
      return 'Todos los productos deben tener referencia.';
    }
    if (totals.productos.some(product => product.precioUnitario <= 0)) {
      return 'Todos los productos deben tener precio.';
    }
    return '';
  };

  const sharePdf = async uri => {
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('No disponible', 'Este celular no permite compartir archivos desde la app.');
      return;
    }
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Enviar cotizacion',
      UTI: 'com.adobe.pdf',
    });
  };

  const openPdf = async uri => {
    try {
      if (Platform.OS === 'android') {
        const contentUri = await FileSystem.getContentUriAsync(uri);
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          flags: 1,
          type: 'application/pdf',
        });
        return;
      }

      await sharePdf(uri);
    } catch (error) {
      Alert.alert(
        'No se pudo abrir',
        'Verifica que el celular tenga una app para ver PDF instalada.'
      );
    }
  };

  const createPdf = async shouldShare => {
    const error = validate();
    if (error) {
      Alert.alert('Falta un dato', error);
      return;
    }

    setSaving(true);
    try {
      await FileSystem.makeDirectoryAsync(QUOTES_DIR, { intermediates: true });
      const html = getQuoteHtml(form, totals);
      const result = await Print.printToFileAsync({ html });
      const fileName = `Cotizacion_${cleanFileName(form.cliente)}_${fileStamp()}.pdf`;
      const uri = `${QUOTES_DIR}${fileName}`;

      await FileSystem.moveAsync({ from: result.uri, to: uri });

      const quote = {
        id: String(Date.now()),
        cliente: form.cliente.trim(),
        total: totals.total,
        uri,
        fileName,
        createdAt: new Date().toISOString(),
      };
      await persistHistory([quote, ...history]);

      if (shouldShare) {
        await sharePdf(uri);
      } else {
        Alert.alert('Lista', 'La cotizacion quedo guardada en el celular.', [
          { text: 'Cerrar', style: 'cancel' },
          { text: 'Abrir PDF', onPress: () => openPdf(uri) },
        ]);
      }
    } catch (error) {
      Alert.alert('Error', String(error?.message || error));
    } finally {
      setSaving(false);
    }
  };

  const deleteQuote = quote => {
    Alert.alert('Eliminar cotizacion', quote.fileName, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await FileSystem.deleteAsync(quote.uri, { idempotent: true });
          await persistHistory(history.filter(item => item.id !== quote.id));
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Cotizador Mancha</Text>
          <View style={styles.tabs}>
            <TabButton active={tab === 'nueva'} label="Nueva" onPress={() => setTab('nueva')} />
            <TabButton active={tab === 'historial'} label="Historial" onPress={() => setTab('historial')} />
          </View>
        </View>

        {tab === 'nueva' ? (
          <QuoteForm
            addProduct={addProduct}
            createPdf={createPdf}
            form={form}
            removeProduct={removeProduct}
            saving={saving}
            setForm={setForm}
            totals={totals}
            updateForm={updateForm}
            updateProduct={updateProduct}
          />
        ) : (
          <History history={history} deleteQuote={deleteQuote} openPdf={openPdf} sharePdf={sharePdf} />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function QuoteForm({
  addProduct,
  createPdf,
  form,
  removeProduct,
  saving,
  setForm,
  totals,
  updateForm,
  updateProduct,
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
    >
      <Section title="Precio">
        <View style={styles.segment}>
          <Choice active={form.tipoPrecio === 'publico'} label="Publico" onPress={() => updateForm('tipoPrecio', 'publico')} />
          <Choice active={form.tipoPrecio === 'distribuidor'} label="Distribuidor" onPress={() => updateForm('tipoPrecio', 'distribuidor')} />
        </View>
        {form.tipoPrecio === 'distribuidor' && (
          <Field label="Utilidad (%)" keyboardType="numeric" value={form.ganancia} onChangeText={value => updateForm('ganancia', value)} />
        )}
      </Section>

      <Section title="Cliente">
        <Field label="Nombre del cliente" value={form.cliente} onChangeText={value => updateForm('cliente', value)} />
        <Field label="Tiempo de entrega (dias habiles)" keyboardType="numeric" value={form.tiempoEntrega} onChangeText={value => updateForm('tiempoEntrega', value)} />
        <Pressable style={styles.checkRow} onPress={() => updateForm('incluirInstalacion', !form.incluirInstalacion)}>
          <View style={[styles.checkbox, form.incluirInstalacion && styles.checkboxActive]}>
            {form.incluirInstalacion && <Text style={styles.checkboxMark}>✓</Text>}
          </View>
          <Text style={styles.checkText}>Agregar valor de instalacion</Text>
        </Pressable>
        {form.incluirInstalacion && (
          <Field label="Valor instalacion" keyboardType="numeric" value={form.valorInstalacion} onChangeText={value => updateForm('valorInstalacion', formatCurrencyInput(value))} />
        )}
      </Section>

      <Section title="Productos">
        {form.productos.map((product, index) => (
          <View key={index} style={styles.product}>
            <View style={styles.productHeader}>
              <Text style={styles.productTitle}>Producto #{index + 1}</Text>
              {form.productos.length > 1 && (
                <Pressable onPress={() => removeProduct(index)}>
                  <Text style={styles.remove}>Quitar</Text>
                </Pressable>
              )}
            </View>
            <Field label="Ubicacion" value={product.ubicacion} onChangeText={value => updateProduct(index, 'ubicacion', value)} />
            <Field label="Referencia" value={product.referencia} onChangeText={value => updateProduct(index, 'referencia', value)} />
            <View style={styles.row}>
              <Field label="Precio" keyboardType="numeric" style={styles.rowField} value={product.precio} onChangeText={value => updateProduct(index, 'precio', formatCurrencyInput(value))} />
              <Field label="Unidades" keyboardType="numeric" style={styles.rowField} value={product.unidades} onChangeText={value => updateProduct(index, 'unidades', value)} />
            </View>
          </View>
        ))}
        <Pressable style={styles.secondaryButton} onPress={addProduct}>
          <Text style={styles.secondaryText}>Agregar producto</Text>
        </Pressable>
      </Section>

      <Section title="Descuento">
        <Pressable style={styles.checkRow} onPress={() => updateForm('incluirDescuento', !form.incluirDescuento)}>
          <View style={[styles.checkbox, form.incluirDescuento && styles.checkboxActive]}>
            {form.incluirDescuento && <Text style={styles.checkboxMark}>✓</Text>}
          </View>
          <Text style={styles.checkText}>Aplicar descuento</Text>
        </Pressable>
        {form.incluirDescuento && (
          <Field label="Descuento (%)" keyboardType="numeric" value={form.descuento} onChangeText={value => updateForm('descuento', value)} />
        )}
        <Pressable style={styles.checkRow} onPress={() => updateForm('incluirIva', !form.incluirIva)}>
          <View style={[styles.checkbox, form.incluirIva && styles.checkboxActive]}>
            {form.incluirIva && <Text style={styles.checkboxMark}>✓</Text>}
          </View>
          <Text style={styles.checkText}>Incluir IVA (19%)</Text>
        </Pressable>
      </Section>

      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>Resumen</Text>
        <Line label="Subtotal" value={money(totals.subtotal)} />
        {form.incluirIva && <Line label="IVA (19%)" value={money(totals.iva)} />}
        {totals.instalacion > 0 && <Line label="Instalacion" value={money(totals.instalacion)} />}
        {totals.descuentoAplicado > 0 && <Line label="Descuento" value={money(totals.descuentoAplicado)} />}
        <Line label="Total" value={money(totals.total)} strong />
      </View>

      <Pressable style={[styles.primaryButton, saving && styles.disabled]} disabled={saving} onPress={() => createPdf(false)}>
        <Text style={styles.primaryText}>{saving ? 'Guardando...' : 'Guardar PDF'}</Text>
      </Pressable>
      <Pressable style={[styles.primaryButton, styles.shareButton, saving && styles.disabled]} disabled={saving} onPress={() => createPdf(true)}>
        <Text style={styles.primaryText}>Guardar y enviar</Text>
      </Pressable>
      <Pressable style={styles.clearButton} onPress={() => setForm(initialForm)}>
        <Text style={styles.clearText}>Limpiar formulario</Text>
      </Pressable>
    </ScrollView>
  );
}

function History({ history, deleteQuote, openPdf, sharePdf }) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {history.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No hay cotizaciones guardadas</Text>
          <Text style={styles.emptyText}>Los PDF que generes apareceran aqui.</Text>
        </View>
      ) : (
        history.map(quote => (
          <View key={quote.id} style={styles.historyItem}>
            <Text style={styles.historyClient}>{quote.cliente}</Text>
            <Text style={styles.historyMeta}>
              {new Date(quote.createdAt).toLocaleDateString('es-CO')} - {money(quote.total)}
            </Text>
            <Text style={styles.fileName}>{quote.fileName}</Text>
            <View style={styles.historyActions}>
              <Pressable style={[styles.smallButton, styles.openButton]} onPress={() => openPdf(quote.uri)}>
                <Text style={styles.smallText}>Abrir</Text>
              </Pressable>
              <Pressable style={styles.smallButton} onPress={() => sharePdf(quote.uri)}>
                <Text style={styles.smallText}>Enviar</Text>
              </Pressable>
              <Pressable style={[styles.smallButton, styles.deleteButton]} onPress={() => deleteQuote(quote)}>
                <Text style={styles.smallText}>Eliminar</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Field({ label, style, ...props }) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...props} placeholderTextColor="#8b9098" style={styles.input} />
    </View>
  );
}

function Choice({ active, label, onPress }) {
  return (
    <Pressable style={[styles.choice, active && styles.choiceActive]} onPress={onPress}>
      <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{label}</Text>
    </Pressable>
  );
}

function TabButton({ active, label, onPress }) {
  return (
    <Pressable style={[styles.tab, active && styles.tabActive]} onPress={onPress}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Line({ label, value, strong }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, strong && styles.lineStrong]}>{label}</Text>
      <Text style={[styles.lineValue, strong && styles.lineStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f4f1ea' },
  container: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? (NativeStatusBar.currentHeight || 0) + 18 : 18,
    paddingBottom: 12,
  },
  title: { color: '#1f2a2e', fontSize: 28, fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tab: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#c9c1b4',
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 10,
  },
  tabActive: { backgroundColor: '#1f6f61', borderColor: '#1f6f61' },
  tabText: { color: '#344044', fontWeight: '800' },
  tabTextActive: { color: '#ffffff' },
  content: { padding: 18, paddingBottom: 160 },
  section: { marginBottom: 18 },
  sectionTitle: { color: '#1f2a2e', fontSize: 18, fontWeight: '800', marginBottom: 10 },
  segment: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#bdc7c1',
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 12,
  },
  choiceActive: { backgroundColor: '#dbe9e4', borderColor: '#1f6f61' },
  choiceText: { color: '#344044', fontWeight: '800' },
  choiceTextActive: { color: '#174d44' },
  field: { marginBottom: 12 },
  label: { color: '#465259', fontSize: 13, fontWeight: '800', marginBottom: 6 },
  input: {
    backgroundColor: '#ffffff',
    borderColor: '#d1c8bb',
    borderRadius: 8,
    borderWidth: 1,
    color: '#1f2a2e',
    fontSize: 16,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  checkRow: { alignItems: 'center', flexDirection: 'row', gap: 10, marginBottom: 8, paddingVertical: 8 },
  checkbox: { backgroundColor: '#ffffff', borderColor: '#1f6f61', borderRadius: 6, borderWidth: 2, height: 22, width: 22 },
  checkboxActive: { backgroundColor: '#1f6f61' },
  checkboxMark: { color: '#ffffff', fontSize: 15, fontWeight: '900', lineHeight: 18, textAlign: 'center' },
  checkText: { color: '#263238', fontSize: 15, fontWeight: '800' },
  product: { backgroundColor: '#fffaf2', borderColor: '#d5cdc1', borderRadius: 8, borderWidth: 1, marginBottom: 12, padding: 12 },
  productHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  productTitle: { color: '#1f2a2e', fontWeight: '900' },
  remove: { color: '#b13d2f', fontWeight: '900' },
  row: { flexDirection: 'row', gap: 10 },
  rowField: { flex: 1 },
  secondaryButton: { alignItems: 'center', backgroundColor: '#ffffff', borderColor: '#1f6f61', borderRadius: 8, borderWidth: 1, minHeight: 44, justifyContent: 'center' },
  secondaryText: { color: '#1f6f61', fontWeight: '900' },
  summary: { backgroundColor: '#1f2a2e', borderRadius: 8, marginBottom: 18, padding: 16 },
  summaryTitle: { color: '#ffffff', fontSize: 18, fontWeight: '900', marginBottom: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  lineLabel: { color: '#dce7e3', fontSize: 15 },
  lineValue: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
  lineStrong: { fontSize: 18, fontWeight: '900' },
  primaryButton: { alignItems: 'center', backgroundColor: '#1f6f61', borderRadius: 8, justifyContent: 'center', marginBottom: 10, minHeight: 50 },
  shareButton: { backgroundColor: '#2f5f9f' },
  disabled: { opacity: 0.6 },
  primaryText: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
  clearButton: { alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  clearText: { color: '#6f433d', fontWeight: '900' },
  empty: { alignItems: 'center', justifyContent: 'center', minHeight: 260 },
  emptyTitle: { color: '#1f2a2e', fontSize: 18, fontWeight: '900', marginBottom: 6, textAlign: 'center' },
  emptyText: { color: '#5a6468', textAlign: 'center' },
  historyItem: { backgroundColor: '#ffffff', borderColor: '#d8d0c4', borderRadius: 8, borderWidth: 1, marginBottom: 12, padding: 14 },
  historyClient: { color: '#1f2a2e', fontSize: 17, fontWeight: '900' },
  historyMeta: { color: '#516066', fontWeight: '800', marginTop: 4 },
  fileName: { color: '#6f777b', fontSize: 12, marginTop: 8 },
  historyActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  smallButton: { alignItems: 'center', backgroundColor: '#2f5f9f', borderRadius: 8, flex: 1, justifyContent: 'center', minHeight: 42 },
  openButton: { backgroundColor: '#1f6f61' },
  deleteButton: { backgroundColor: '#9f3d32' },
  smallText: { color: '#ffffff', fontWeight: '900' },
});
