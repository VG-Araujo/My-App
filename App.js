import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as NavigationBar from "expo-navigation-bar";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";

/* ============================ CONSTANTES ============================ */

const STORAGE_KEY = "minhas_contas_v1";
const SORT_STORAGE_KEY = "minhas_contas_ordem_v1";
const THEME_STORAGE_KEY = "minhas_contas_tema_v1";
const RENDAS_STORAGE_KEY = "minhas_contas_rendas_v1";

const CATEGORIAS = [
  "Moradia",
  "Água / Luz / Internet",
  "Cartão de Crédito",
  "Alimentação",
  "Transporte",
  "Saúde",
  "Educação",
  "Lazer",
  "Outros",
];

const COR_CAT = {
  Moradia: { bg: "#e0e7ff", fg: "#3730a3" },
  "Água / Luz / Internet": { bg: "#e0f2fe", fg: "#075985" },
  "Cartão de Crédito": { bg: "#fae8ff", fg: "#86198f" },
  Alimentação: { bg: "#ffedd5", fg: "#9a3412" },
  Transporte: { bg: "#dbeafe", fg: "#1e40af" },
  Saúde: { bg: "#ffe4e6", fg: "#9f1239" },
  Educação: { bg: "#ccfbf1", fg: "#115e59" },
  Lazer: { bg: "#dcfce7", fg: "#166534" },
  Outros: { bg: "#e2e8f0", fg: "#334155" },
};

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const formVazio = () => ({
  categoria: "",
  descricao: "",
  vencimento: "",
  melhorDia: "",
  valor: "",
  recorrente: false,
  tipoRec: "fixa",
  qtd: "2",
  aplicarFuturas: false,
});

/* ============================ FUNÇÕES AUXILIARES ============================ */

function gerarId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function obterMesAtual() {
  const h = new Date();
  return `${h.getFullYear()}-${pad(h.getMonth() + 1)}`;
}

function hojeIso() {
  const h = new Date();
  return `${h.getFullYear()}-${pad(h.getMonth() + 1)}-${pad(h.getDate())}`;
}

function formatarMoeda(valor) {
  const n = Number(valor) || 0;
  const [inteiro, decimal] = Math.abs(n).toFixed(2).split(".");
  const comPontos = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}R$ ${comPontos},${decimal}`;
}

function formatarData(dataISO) {
  if (!dataISO) return "-";
  const [ano, mes, dia] = dataISO.split("-");
  return `${dia}/${mes}/${ano}`;
}

function formatarMesAno(anoMes) {
  const [ano, mes] = anoMes.split("-").map(Number);
  return `${MESES[mes - 1]} de ${ano}`;
}

function formatarMesCurto(anoMes) {
  const [ano, mes] = anoMes.split("-").map(Number);
  return `${MESES[mes - 1].slice(0, 3)}/${ano}`;
}

function adicionarMeses(dataISO, mesesParaAdicionar) {
  if (!dataISO) return "";
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const dataAlvo = new Date(ano, mes - 1 + mesesParaAdicionar, 1);
  const ultimoDia = new Date(
    dataAlvo.getFullYear(),
    dataAlvo.getMonth() + 1,
    0,
  ).getDate();
  const diaAjustado = Math.min(dia, ultimoDia);
  return `${dataAlvo.getFullYear()}-${pad(dataAlvo.getMonth() + 1)}-${pad(
    diaAjustado,
  )}`;
}

function isoParaDate(iso) {
  if (!iso) return new Date();
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

function dateParaIso(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

function normalizarContasImportadas(listaBruta) {
  if (!Array.isArray(listaBruta)) return [];

  return listaBruta
    .filter(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof item.descricao === "string" &&
        item.descricao.trim() !== "" &&
        !Number.isNaN(Number(item.valor)),
    )
    .map((item) => {
      const venc =
        typeof item.vencimento === "string" && item.vencimento
          ? item.vencimento
          : "";
      const melhor =
        typeof item.melhorDia === "string" && item.melhorDia
          ? item.melhorDia
          : venc;

      return {
        id: item.id ? String(item.id) : gerarId(),
        grupoId: item.grupoId ? String(item.grupoId) : undefined,
        categoria:
          typeof item.categoria === "string" && item.categoria
            ? item.categoria
            : "Outros",
        descricao: item.descricao.trim(),
        vencimento: venc || melhor,
        melhorDia: melhor || venc,
        valor: Number(item.valor),
        paga: Boolean(item.paga),
        tipoRecorrencia: ["unica", "fixa", "parcelada"].includes(
          item.tipoRecorrencia,
        )
          ? item.tipoRecorrencia
          : "unica",
        parcelaAtual: item.parcelaAtual ? Number(item.parcelaAtual) : undefined,
        totalParcelas: item.totalParcelas
          ? Number(item.totalParcelas)
          : undefined,
      };
    })
    .filter((item) => item.vencimento && item.melhorDia);
}

/* RENDAS: INICIO */

const formRendaVazio = () => ({
  modo: "simples",
  descricao: "",
  valor: "",
  data: "",
  fixa: false,
  dia: "",
  total: "",
  pct: "40",
  dia1: "20",
  dia2: "5",
  mesSeguinte: true,
  mesSeguinteManual: false,
  incluirMesAnterior: false,
});

function diaValido(d) {
  return Number.isInteger(d) && d >= 1 && d <= 31;
}

function mesAnterior(mes) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 2, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function proximoMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function dataNoMes(mes, diaDesejado) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  const dia = Math.min(Math.max(1, diaDesejado), ultimo);
  return `${mes}-${pad(dia)}`;
}

function arred(n) {
  return Math.round(n * 100) / 100;
}

// Entradas que acontecem em um mês.
// Quando uma entrada é a 2ª parcela de um salário dividido com "mesSeguinte",
// a data de recebimento cai no mês atual, mas sua competência (salário de referência)
// pertence ao mês anterior (ex.: 40% em 20/11 e 60% em 05/12 = salário de Novembro).
function ocorrenciasRendas(rendas, mes) {
  const saida = [];
  rendas.forEach((r) => {
    const recebidas = r.recebidas || {};
    if (r.tipo === "fixa") {
      if (r.inicio > mes) return;
      if (r.fim && r.fim < mes) return;
      const data = dataNoMes(mes, r.dia);
      const ehParte2MesSeguinte =
        r.salarioParte === 2 && Boolean(r.mesSeguinte);
      const competencia = ehParte2MesSeguinte ? mesAnterior(mes) : mes;
      saida.push({
        key: `${r.id}_${mes}`,
        renda: r,
        data,
        competencia,
        recebida: !!recebidas[mes],
      });
    } else {
      if (!r.data || !r.data.startsWith(mes)) return;
      saida.push({
        key: `${r.id}_${mes}`,
        renda: r,
        data: r.data,
        competencia: mes,
        recebida: !!recebidas[mes],
      });
    }
  });
  return saida.sort(
    (a, b) =>
      a.data.localeCompare(b.data) ||
      a.renda.descricao.localeCompare(b.renda.descricao),
  );
}

// Divide um salário em duas parcelas (ex.: 40% + 60%)
function calcularDivisao(f) {
  const total = parseFloat(String(f.total).replace(",", "."));
  const pct = parseFloat(String(f.pct).replace(",", "."));
  if (!(total > 0) || !(pct > 0 && pct < 100)) return null;
  const v1 = Math.round(total * pct) / 100;
  const v2 = arred(total - v1);
  return { v1, v2, p1: pct, p2: arred(100 - pct) };
}

function pctTexto(p) {
  return String(p).replace(".", ",");
}

function novaRendaFixa(descricao, valor, dia, inicio, extras = {}) {
  return {
    id: gerarId(),
    descricao,
    valor,
    tipo: "fixa",
    data: "",
    dia,
    inicio,
    fim: null,
    recebidas: {},
    ...extras,
  };
}

// Cria o par de parcelas vinculadas ao mesmo salário (ex.: 40% em 20/11 e 60% em 05/12).
function criarParSalarioDividido({
  descricao,
  total,
  pct,
  dia1,
  dia2,
  mesSeguinte,
  competenciaInicio,
  incluirMesAnterior = false,
}) {
  const div = calcularDivisao({ total, pct });
  const grupoId = gerarId();
  const salarioTotal = arred(parseFloat(String(total).replace(",", ".")));
  const inicioParte1 = competenciaInicio;
  const inicioParte2 = mesSeguinte
    ? incluirMesAnterior
      ? competenciaInicio
      : proximoMes(competenciaInicio)
    : competenciaInicio;

  const metadados = {
    salarioGrupoId: grupoId,
    salarioBaseNome: descricao,
    salarioTotal,
    dia1,
    dia2,
    mesSeguinte,
  };

  return [
    novaRendaFixa(
      `${descricao} (${pctTexto(div.p1)}%)`,
      div.v1,
      dia1,
      inicioParte1,
      {
        ...metadados,
        salarioPct: div.p1,
        salarioParte: 1,
      },
    ),
    novaRendaFixa(
      `${descricao} (${pctTexto(div.p2)}%)`,
      div.v2,
      dia2,
      inicioParte2,
      {
        ...metadados,
        salarioPct: div.p2,
        salarioParte: 2,
      },
    ),
  ];
}

// Edita uma entrada mensal a partir de "mes": meses anteriores ficam como estavam.
function editarRendaFixa(rendas, original, mes, dados) {
  if (original.inicio >= mes) {
    return rendas.map((r) => (r.id === original.id ? { ...r, ...dados } : r));
  }
  const antigas = {};
  const futuras = {};
  Object.keys(original.recebidas || {}).forEach((k) => {
    if (k < mes) antigas[k] = original.recebidas[k];
    else futuras[k] = original.recebidas[k];
  });
  const novas = rendas.map((r) =>
    r.id === original.id
      ? { ...r, fim: mesAnterior(mes), recebidas: antigas }
      : r,
  );
  novas.push({
    ...original,
    ...dados,
    id: gerarId(),
    inicio: mes,
    recebidas: futuras,
  });
  return novas;
}

// Localiza a parcela (1 ou 2) de um salário dividido ativa para o mês de pagamento informado.
function buscarParcelaSalario(rendas, grupoId, parte, mesPagamento) {
  const candidatas = rendas.filter(
    (r) => r.salarioGrupoId === grupoId && r.salarioParte === parte,
  );
  if (candidatas.length === 0) return null;
  const ativa = candidatas.find(
    (r) => r.inicio <= mesPagamento && (!r.fim || r.fim >= mesPagamento),
  );
  if (ativa) return ativa;
  return candidatas.sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
}

// Edita um salário dividido inteiro a partir da competência escolhida (ex.: Dezembro),
// preservando a 2ª parcela do mês anterior (ex.: 05/12 referente a Novembro).
function editarSalarioDividido(
  rendas,
  grupoId,
  compAlvo,
  { descricao, total, pct, dia1, dia2, mesSeguinte },
) {
  const div = calcularDivisao({ total, pct });
  const salarioTotal = arred(parseFloat(String(total).replace(",", ".")));
  const mesPag1 = compAlvo;
  const orig1 = buscarParcelaSalario(rendas, grupoId, 1, mesPag1);

  const probe2 = rendas.find(
    (r) => r.salarioGrupoId === grupoId && r.salarioParte === 2,
  );
  const mesSeguinteOrig = probe2 ? Boolean(probe2.mesSeguinte) : mesSeguinte;
  const mesPag2Orig = mesSeguinteOrig ? proximoMes(compAlvo) : compAlvo;
  const mesPag2Novo = mesSeguinte ? proximoMes(compAlvo) : compAlvo;
  const orig2 = buscarParcelaSalario(rendas, grupoId, 2, mesPag2Orig);

  const metadados = {
    salarioGrupoId: grupoId,
    salarioBaseNome: descricao,
    salarioTotal,
    dia1,
    dia2,
    mesSeguinte,
  };

  let atualizadas = [...rendas];

  if (orig1) {
    atualizadas = editarRendaFixa(atualizadas, orig1, mesPag1, {
      ...metadados,
      descricao: `${descricao} (${pctTexto(div.p1)}%)`,
      valor: div.v1,
      dia: dia1,
      salarioPct: div.p1,
      salarioParte: 1,
    });
  }

  if (orig2) {
    const dadosParte2 = {
      ...metadados,
      descricao: `${descricao} (${pctTexto(div.p2)}%)`,
      valor: div.v2,
      dia: dia2,
      salarioPct: div.p2,
      salarioParte: 2,
    };

    if (orig2.inicio >= mesPag2Orig) {
      atualizadas = atualizadas.map((r) =>
        r.id === orig2.id
          ? { ...r, ...dadosParte2, inicio: mesPag2Novo }
          : r,
      );
    } else {
      const antigas = {};
      const futuras = {};
      Object.keys(orig2.recebidas || {}).forEach((k) => {
        if (k < mesPag2Orig) antigas[k] = orig2.recebidas[k];
        else if (k >= mesPag2Novo) futuras[k] = orig2.recebidas[k];
      });
      atualizadas = atualizadas.map((r) =>
        r.id === orig2.id
          ? { ...r, fim: mesAnterior(mesPag2Orig), recebidas: antigas }
          : r,
      );
      atualizadas.push({
        ...orig2,
        ...dadosParte2,
        id: gerarId(),
        inicio: mesPag2Novo,
        fim: null,
        recebidas: futuras,
      });
    }
  }

  return atualizadas;
}

// Encerra uma entrada mensal de "mes" em diante.
function encerrarRendaFixa(rendas, renda, mes) {
  if (renda.inicio >= mes) return rendas.filter((r) => r.id !== renda.id);
  return rendas.map((r) => {
    if (r.id !== renda.id) return r;
    const rec = {};
    Object.keys(r.recebidas || {}).forEach((k) => {
      if (k < mes) rec[k] = r.recebidas[k];
    });
    return { ...r, fim: mesAnterior(mes), recebidas: rec };
  });
}

// Encerra ambas as parcelas de um salário dividido a partir da competência escolhida.
function encerrarSalarioDividido(rendas, grupoId, compAlvo) {
  const orig1 = buscarParcelaSalario(rendas, grupoId, 1, compAlvo);
  const probe2 = rendas.find(
    (r) => r.salarioGrupoId === grupoId && r.salarioParte === 2,
  );
  const mesPag2 =
    probe2 && probe2.mesSeguinte ? proximoMes(compAlvo) : compAlvo;
  const orig2 = buscarParcelaSalario(rendas, grupoId, 2, mesPag2);

  let atualizadas = [...rendas];
  if (orig1) {
    atualizadas = encerrarRendaFixa(atualizadas, orig1, compAlvo);
  }
  if (orig2) {
    atualizadas = encerrarRendaFixa(atualizadas, orig2, mesPag2);
  }
  return atualizadas;
}

// Junta entradas e contas em ordem de data, com saldo corrido.
function montarFluxo(ocorrencias, contasDoMes, ordem) {
  const eventos = [];
  ocorrencias.forEach((o) => {
    const vinculado = Boolean(o.renda.salarioGrupoId);
    eventos.push({
      key: `e_${o.key}`,
      tipo: "entrada",
      data: o.data,
      descricao: o.renda.descricao,
      competencia: o.competencia,
      vinculado,
      valor: Number(o.renda.valor),
      feito: o.recebida,
    });
  });
  contasDoMes.forEach((c) => {
    eventos.push({
      key: `c_${c.id}`,
      tipo: "conta",
      data: ordem === "melhorDia" ? c.melhorDia : c.vencimento,
      descricao: c.descricao,
      valor: -Number(c.valor),
      feito: !!c.paga,
    });
  });
  eventos.sort(
    (a, b) =>
      a.data.localeCompare(b.data) ||
      (a.tipo === b.tipo ? 0 : a.tipo === "entrada" ? -1 : 1),
  );

  let saldo = 0;
  let menorSaldo = null;
  let primeiroNegativo = null;
  eventos.forEach((e) => {
    saldo = arred(saldo + e.valor);
    e.saldo = saldo;
    if (menorSaldo === null || saldo < menorSaldo.saldo) {
      menorSaldo = { saldo, data: e.data };
    }
    if (primeiroNegativo === null && saldo < 0) {
      primeiroNegativo = { saldo, data: e.data };
    }
  });
  return { eventos, menorSaldo, primeiroNegativo, saldoFinal: saldo };
}

function normalizarRendasImportadas(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter(
      (r) =>
        r &&
        typeof r === "object" &&
        typeof r.descricao === "string" &&
        r.descricao.trim() !== "" &&
        !Number.isNaN(Number(r.valor)),
    )
    .map((r) => {
      const dia = Math.floor(Number(r.dia));
      const item = {
        id: r.id ? String(r.id) : gerarId(),
        descricao: r.descricao.trim(),
        valor: Number(r.valor),
        tipo: r.tipo === "fixa" ? "fixa" : "unica",
        data: typeof r.data === "string" ? r.data : "",
        dia: dia >= 1 && dia <= 31 ? dia : 1,
        inicio: typeof r.inicio === "string" ? r.inicio : "",
        fim: typeof r.fim === "string" && r.fim ? r.fim : null,
        recebidas:
          r.recebidas && typeof r.recebidas === "object" ? r.recebidas : {},
      };
      if (r.salarioGrupoId) {
        item.salarioGrupoId = String(r.salarioGrupoId);
        if (typeof r.salarioBaseNome === "string") {
          item.salarioBaseNome = r.salarioBaseNome;
        }
        if (!Number.isNaN(Number(r.salarioTotal))) {
          item.salarioTotal = Number(r.salarioTotal);
        }
        if (!Number.isNaN(Number(r.salarioPct))) {
          item.salarioPct = Number(r.salarioPct);
        }
        if (r.salarioParte === 1 || r.salarioParte === 2) {
          item.salarioParte = r.salarioParte;
        }
        if (diaValido(Number(r.dia1))) item.dia1 = Number(r.dia1);
        if (diaValido(Number(r.dia2))) item.dia2 = Number(r.dia2);
        item.mesSeguinte = Boolean(r.mesSeguinte);
      }
      return item;
    })
    .filter((r) =>
      r.tipo === "fixa"
        ? /^\d{4}-\d{2}$/.test(r.inicio)
        : /^\d{4}-\d{2}-\d{2}$/.test(r.data),
    );
}

function resumoImportacao(imp) {
  const n = imp.lista.length;
  let txt = `${n} ${n === 1 ? "conta" : "contas"}`;
  if (imp.rendas && imp.rendas.length > 0) {
    const m = imp.rendas.length;
    txt += ` e ${m} ${m === 1 ? "entrada" : "entradas"}`;
  }
  return txt;
}

/* RENDAS: FIM */

/* ============================ BARRA DE NAVEGAÇÃO (ANDROID) ============================ */

function useBarraNavegacaoOculta(gatilho) {
  useEffect(() => {
    if (Platform.OS !== "android") return undefined;

    const ocultar = () => {
      NavigationBar.setVisibilityAsync("hidden").catch(() => {});
    };

    ocultar();
    const sub = AppState.addEventListener("change", (estado) => {
      if (estado === "active") ocultar();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const t = setTimeout(() => {
      NavigationBar.setVisibilityAsync("hidden").catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [gatilho]);
}

/* ============================ COMPONENTES ============================ */

function DateField({ label, value, onChange }) {
  const { st, escuro } = useTema();
  const [show, setShow] = useState(false);

  const abrir = () => {
    if (!value) onChange(hojeIso());
    setShow(true);
  };

  const aoMudar = (event, selecionada) => {
    if (Platform.OS === "android") {
      setShow(false);
      if (event.type === "set" && selecionada) {
        onChange(dateParaIso(selecionada));
      }
    } else if (selecionada) {
      onChange(dateParaIso(selecionada));
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Text style={st.label}>{label}</Text>
      <TouchableOpacity style={st.input} onPress={abrir} activeOpacity={0.8}>
        <Text style={value ? st.inputTexto : st.inputPlaceholder}>
          {value ? formatarData(value) : "Selecionar"}
        </Text>
      </TouchableOpacity>
      {show && (
        <DateTimePicker
          value={isoParaDate(value)}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          themeVariant={escuro ? "dark" : "light"}
          textColor={escuro ? "#ffffff" : "#000000"}
          onChange={aoMudar}
        />
      )}
      {show && Platform.OS === "ios" && (
        <TouchableOpacity
          style={st.btnConcluirData}
          onPress={() => setShow(false)}
        >
          <Text style={st.btnConcluirDataTxt}>Concluir</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function KpiCard({ rotulo, valor, estilo, corValor, compacto }) {
  const { st } = useTema();
  return (
    <View style={[st.kpi, estilo]}>
      <Text style={st.kpiRotulo} numberOfLines={1}>
        {rotulo}
      </Text>
      <Text
        style={[
          st.kpiValor,
          compacto && st.kpiValorCompacto,
          { color: corValor },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {valor}
      </Text>
    </View>
  );
}

function ContaItem({
  conta,
  aberta,
  editando,
  onToggle,
  onEditar,
  onPagar,
  onExcluir,
}) {
  const { st } = useTema();
  const cor = COR_CAT[conta.categoria] || COR_CAT.Outros;

  return (
    <View
      style={[
        st.item,
        { borderLeftColor: conta.paga ? "#059669" : "#3b82f6" },
        conta.paga && st.itemPaga,
        editando && st.itemEditando,
      ]}
    >
      <TouchableOpacity
        style={st.itemCabeca}
        activeOpacity={0.7}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberta }}
      >
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text
            style={[st.itemTitulo, conta.paga && st.riscado]}
            numberOfLines={aberta ? undefined : 1}
          >
            {conta.descricao}
          </Text>
          <View style={st.itemSub}>
            <View style={[st.pill, { backgroundColor: cor.bg }]}>
              <Text style={[st.pillTxt, { color: cor.fg }]}>
                {conta.categoria}
              </Text>
            </View>
            <Text style={st.itemVence}>
              {conta.paga
                ? "✓ Paga"
                : `Vence ${formatarData(conta.vencimento).slice(0, 5)}`}
            </Text>
          </View>
        </View>

        <View style={st.itemDireita}>
          <Text style={[st.itemValor, conta.paga && st.itemValorPago]}>
            {formatarMoeda(conta.valor)}
          </Text>
          <Text style={st.chevron}>{aberta ? "▲" : "▼"}</Text>
        </View>
      </TouchableOpacity>

      {aberta && (
        <View style={st.itemCorpo}>
          {conta.tipoRecorrencia !== "unica" && (
            <View style={st.badgesLinha}>
              {conta.tipoRecorrencia === "fixa" && (
                <View style={[st.badge, { backgroundColor: "#e0e7ff" }]}>
                  <Text style={[st.badgeTxt, { color: "#3730a3" }]}>
                    ↻ Mensal
                  </Text>
                </View>
              )}
              {conta.tipoRecorrencia === "parcelada" && (
                <View style={[st.badge, { backgroundColor: "#fef3c7" }]}>
                  <Text style={[st.badgeTxt, { color: "#92400e" }]}>
                    Parcela {conta.parcelaAtual}/{conta.totalParcelas}
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={st.datas}>
            <View style={{ flex: 1 }}>
              <Text style={st.dataRotulo}>Melhor dia</Text>
              <Text style={st.dataValor}>{formatarData(conta.melhorDia)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.dataRotulo}>Vencimento</Text>
              <Text style={st.dataValor}>{formatarData(conta.vencimento)}</Text>
            </View>
          </View>

          <View style={st.acoes}>
            <TouchableOpacity
              style={[st.btnAcao, st.btnEditar]}
              onPress={onEditar}
            >
              <Text style={[st.btnAcaoTxt, st.btnEditarTxt]}>Editar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                st.btnAcao,
                { flex: 1 },
                conta.paga ? st.btnReabrir : st.btnPagar,
              ]}
              onPress={onPagar}
            >
              <Text
                style={[
                  st.btnAcaoTxt,
                  conta.paga ? st.btnReabrirTxt : st.btnPagarTxt,
                ]}
              >
                {conta.paga ? "Reabrir" : "✓ Pagar"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.btnAcao, st.btnExcluir]}
              onPress={onExcluir}
            >
              <Text style={[st.btnAcaoTxt, st.btnExcluirTxt]}>Excluir</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

function RendaItem({
  ocorrencia,
  aberta,
  onToggle,
  onEditar,
  onReceber,
  onExcluir,
}) {
  const { st } = useTema();
  const { renda, data, competencia, recebida } = ocorrencia;
  const fixa = renda.tipo === "fixa";
  const vinculado = Boolean(renda.salarioGrupoId);

  const outroMes = vinculado
    ? renda.salarioParte === 1
      ? renda.mesSeguinte
        ? proximoMes(competencia)
        : competencia
      : competencia
    : null;
  const outroDia = vinculado
    ? renda.salarioParte === 1
      ? renda.dia2
      : renda.dia1
    : null;
  const outroValor =
    vinculado && renda.salarioTotal
      ? arred(renda.salarioTotal - Number(renda.valor))
      : null;

  return (
    <View
      style={[
        st.item,
        { borderLeftColor: recebida ? "#059669" : "#f59e0b" },
        recebida && st.itemPaga,
      ]}
    >
      <TouchableOpacity
        style={st.itemCabeca}
        activeOpacity={0.7}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberta }}
      >
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={st.itemTitulo} numberOfLines={aberta ? undefined : 1}>
            {renda.descricao}
          </Text>
          <View style={[st.itemSub, { flexWrap: "wrap" }]}>
            <Text style={st.itemVence}>
              {recebida
                ? `✓ Recebida em ${formatarData(data).slice(0, 5)}`
                : `Recebe em ${formatarData(data).slice(0, 5)}`}
            </Text>
            {vinculado && (
              <View style={[st.pill, { backgroundColor: "#e0e7ff" }]}>
                <Text style={[st.pillTxt, { color: "#3730a3" }]}>
                  Ref. {formatarMesCurto(competencia)}
                </Text>
              </View>
            )}
            {fixa && !vinculado && <Text style={st.itemVence}>· ↻ Mensal</Text>}
          </View>
        </View>

        <View style={st.itemDireita}>
          <Text style={[st.itemValor, st.itemValorEntrada]}>
            + {formatarMoeda(renda.valor)}
          </Text>
          <Text style={st.chevron}>{aberta ? "▲" : "▼"}</Text>
        </View>
      </TouchableOpacity>

      {aberta && (
        <View style={st.itemCorpo}>
          <View style={st.datas}>
            <View style={{ flex: 1 }}>
              <Text style={st.dataRotulo}>Data de recebimento</Text>
              <Text style={st.dataValor}>{formatarData(data)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.dataRotulo}>
                {vinculado ? "Salário referente a" : "Tipo"}
              </Text>
              <Text style={st.dataValor}>
                {vinculado
                  ? formatarMesAno(competencia)
                  : fixa
                    ? `Mensal (dia ${renda.dia})`
                    : "Única"}
              </Text>
            </View>
          </View>

          {vinculado && outroValor !== null && (
            <Text style={st.dica}>
              Parte {renda.salarioParte} de 2 ({pctTexto(renda.salarioPct)}% de{" "}
              {formatarMoeda(renda.salarioTotal)}) ·{" "}
              {renda.salarioParte === 1 ? "2ª parcela" : "1ª parcela"}:{" "}
              {formatarMoeda(outroValor)} em{" "}
              {formatarData(dataNoMes(outroMes, outroDia))}.
            </Text>
          )}

          <View style={st.acoes}>
            <TouchableOpacity
              style={[st.btnAcao, st.btnEditar]}
              onPress={onEditar}
            >
              <Text style={[st.btnAcaoTxt, st.btnEditarTxt]}>Editar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                st.btnAcao,
                { flex: 1 },
                recebida ? st.btnReabrir : st.btnPagar,
              ]}
              onPress={onReceber}
            >
              <Text
                style={[
                  st.btnAcaoTxt,
                  recebida ? st.btnReabrirTxt : st.btnPagarTxt,
                ]}
              >
                {recebida ? "Desfazer" : "✓ Já recebi"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.btnAcao, st.btnExcluir]}
              onPress={onExcluir}
            >
              <Text style={[st.btnAcaoTxt, st.btnExcluirTxt]}>Excluir</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

function FluxoItem({ evento }) {
  const { st } = useTema();
  const entrada = evento.tipo === "entrada";

  return (
    <View style={[st.fluxoLinha, evento.feito && st.itemPaga]}>
      <View style={st.fluxoData}>
        <Text style={st.fluxoDataTxt}>
          {formatarData(evento.data).slice(0, 5)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={st.fluxoDesc} numberOfLines={1}>
          {evento.descricao}
        </Text>
        <Text style={st.fluxoTipo}>
          {entrada
            ? `${evento.feito ? "Entrada · recebida" : "Entrada"}${
                evento.vinculado
                  ? ` · ref. ${formatarMesCurto(evento.competencia)}`
                  : ""
              }`
            : evento.feito
              ? "Conta · paga"
              : "Conta"}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text
          style={[st.fluxoValor, entrada ? st.fluxoSaldoPos : st.fluxoSaida]}
        >
          {entrada ? "+" : "−"} {formatarMoeda(Math.abs(evento.valor))}
        </Text>
        <Text style={[st.fluxoSaldo, evento.saldo < 0 && st.fluxoSaldoNeg]}>
          Saldo {formatarMoeda(evento.saldo)}
        </Text>
      </View>
    </View>
  );
}

/* ============================ TELA PRINCIPAL ============================ */

function MinhasContas() {
  const { st, cores, escuro, alternarTema } = useTema();
  const [contas, setContas] = useState([]);
  const [carregado, setCarregado] = useState(false);
  const [ordem, setOrdem] = useState("vencimento");
  const [filtro, setFiltro] = useState("todas");
  const [mes, setMes] = useState(obterMesAtual());
  const [abertos, setAbertos] = useState({});
  const [aba, setAba] = useState("contas");

  const [rendas, setRendas] = useState([]);
  const [formRendaAberto, setFormRendaAberto] = useState(false);
  // null | { id, grupoId?, compAlvo? }
  const [rendaEdicao, setRendaEdicao] = useState(null);
  const [fr, setFr] = useState(formRendaVazio());

  const [formAberto, setFormAberto] = useState(false);
  const [edicaoId, setEdicaoId] = useState(null);
  const [f, setF] = useState(formVazio());

  // painel de backup: null | "menu" | "colar" | "importar"
  const [painel, setPainel] = useState(null);
  const [textoCola, setTextoCola] = useState("");
  const [importacao, setImportacao] = useState(null);

  const [aviso, setAviso] = useState("");
  const avisoTimer = useRef(null);

  useBarraNavegacaoOculta(`${formAberto}-${formRendaAberto}-${painel}`);

  /* ---------- persistência ---------- */
  useEffect(() => {
    (async () => {
      try {
        const salvo = await AsyncStorage.getItem(STORAGE_KEY);
        if (salvo) setContas(JSON.parse(salvo));
      } catch (e) {}
      try {
        const salvasRendas = await AsyncStorage.getItem(RENDAS_STORAGE_KEY);
        if (salvasRendas) setRendas(JSON.parse(salvasRendas));
      } catch (e) {}
      try {
        const o = await AsyncStorage.getItem(SORT_STORAGE_KEY);
        if (o) setOrdem(o);
      } catch (e) {}
      setCarregado(true);
    })();
  }, []);

  useEffect(() => {
    if (carregado) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(contas)).catch(() => {});
    }
  }, [contas, carregado]);

  useEffect(() => {
    if (carregado) {
      AsyncStorage.setItem(SORT_STORAGE_KEY, ordem).catch(() => {});
    }
  }, [ordem, carregado]);

  useEffect(() => {
    if (carregado) {
      AsyncStorage.setItem(RENDAS_STORAGE_KEY, JSON.stringify(rendas)).catch(
        () => {},
      );
    }
  }, [rendas, carregado]);

  function mostrarAviso(mensagem) {
    setAviso(mensagem);
    clearTimeout(avisoTimer.current);
    avisoTimer.current = setTimeout(() => setAviso(""), 4500);
  }

  /* ---------- dados derivados ---------- */
  const contasDoMes = useMemo(() => {
    return contas
      .filter((c) => (c.melhorDia || c.vencimento).startsWith(mes))
      .sort((a, b) => {
        if (ordem === "melhorDia") {
          return (
            a.melhorDia.localeCompare(b.melhorDia) ||
            a.vencimento.localeCompare(b.vencimento)
          );
        }
        return (
          a.vencimento.localeCompare(b.vencimento) ||
          a.melhorDia.localeCompare(b.melhorDia)
        );
      });
  }, [contas, mes, ordem]);

  const { totalPago, totalPendente, totalGeral, percentual } = useMemo(() => {
    let pago = 0;
    let pendente = 0;
    contasDoMes.forEach((c) => {
      if (c.paga) pago += Number(c.valor);
      else pendente += Number(c.valor);
    });
    const geral = pago + pendente;
    return {
      totalPago: pago,
      totalPendente: pendente,
      totalGeral: geral,
      percentual: geral > 0 ? Math.round((pago / geral) * 100) : 0,
    };
  }, [contasDoMes]);

  const exibidas = useMemo(
    () =>
      contasDoMes.filter((c) => {
        if (filtro === "pendentes") return !c.paga;
        if (filtro === "pagas") return c.paga;
        return true;
      }),
    [contasDoMes, filtro],
  );

  const ocorrencias = useMemo(
    () => ocorrenciasRendas(rendas, mes),
    [rendas, mes],
  );

  const { entradasTotal, recebidoTotal } = useMemo(() => {
    let total = 0;
    let recebido = 0;
    ocorrencias.forEach((o) => {
      total += Number(o.renda.valor);
      if (o.recebida) recebido += Number(o.renda.valor);
    });
    return { entradasTotal: arred(total), recebidoTotal: arred(recebido) };
  }, [ocorrencias]);

  const saldoPrevisto = arred(entradasTotal - totalGeral);

  const fluxo = useMemo(
    () => montarFluxo(ocorrencias, contasDoMes, ordem),
    [ocorrencias, contasDoMes, ordem],
  );

  const ehMesAtual = mes === obterMesAtual();

  function alterarMes(delta) {
    const [ano, m] = mes.split("-").map(Number);
    const d = new Date(ano, m - 1 + delta, 1);
    setMes(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }

  /* ---------- abas expansíveis ---------- */
  function animar() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }

  function alternarAberta(id) {
    animar();
    setAbertos((anterior) => ({ ...anterior, [id]: !anterior[id] }));
  }

  const idsAba =
    aba === "contas"
      ? exibidas.map((c) => c.id)
      : aba === "entradas"
        ? ocorrencias.map((o) => o.key)
        : [];
  const todasAbertas = idsAba.length > 0 && idsAba.every((id) => abertos[id]);

  function alternarTodas() {
    animar();
    const novo = { ...abertos };
    idsAba.forEach((id) => {
      if (todasAbertas) delete novo[id];
      else novo[id] = true;
    });
    setAbertos(novo);
  }

  function mudarAba(chave) {
    animar();
    setAba(chave);
  }

  /* ---------- formulário de contas ---------- */
  function setCampo(campo, valor) {
    setF((anterior) => ({ ...anterior, [campo]: valor }));
  }

  function abrirNovo() {
    setEdicaoId(null);
    setF(formVazio());
    setFormAberto(true);
  }

  function iniciarEdicao(conta) {
    setEdicaoId(conta.id);
    setF({
      ...formVazio(),
      categoria: conta.categoria,
      descricao: conta.descricao,
      vencimento: conta.vencimento,
      melhorDia: conta.melhorDia,
      valor: String(conta.valor).replace(".", ","),
      recorrente: conta.tipoRecorrencia === "fixa",
    });
    setFormAberto(true);
  }

  function fecharForm() {
    setFormAberto(false);
    setEdicaoId(null);
    setF(formVazio());
  }

  const contaEmEdicao = edicaoId ? contas.find((c) => c.id === edicaoId) : null;
  const edicaoParcelada =
    contaEmEdicao && contaEmEdicao.tipoRecorrencia === "parcelada";

  function salvar() {
    const valor = parseFloat(String(f.valor).replace(",", "."));
    const descricao = f.descricao.trim();

    if (
      !f.categoria ||
      !descricao ||
      !f.vencimento ||
      !f.melhorDia ||
      !(valor > 0)
    ) {
      Alert.alert(
        "Campos obrigatórios",
        "Preencha categoria, descrição, as duas datas e um valor maior que zero.",
      );
      return;
    }

    const { categoria, vencimento, melhorDia } = f;

    if (edicaoId !== null) {
      const original = contas.find((c) => c.id === edicaoId);
      if (!original) {
        fecharForm();
        return;
      }

      const ehParcelada = original.tipoRecorrencia === "parcelada";
      const aplicarNasFuturas = ehParcelada && f.aplicarFuturas;

      const novas = contas.map((c) => {
        if (c.id === edicaoId) {
          if (ehParcelada) {
            return { ...c, categoria, descricao, vencimento, melhorDia, valor };
          }
          const tornouFixa = f.recorrente;
          return {
            ...c,
            categoria,
            descricao,
            vencimento,
            melhorDia,
            valor,
            tipoRecorrencia: tornouFixa ? "fixa" : "unica",
            grupoId: tornouFixa ? c.grupoId || gerarId() : undefined,
          };
        }

        if (
          aplicarNasFuturas &&
          c.grupoId &&
          c.grupoId === original.grupoId &&
          !c.paga &&
          c.parcelaAtual > original.parcelaAtual
        ) {
          return { ...c, categoria, descricao, valor };
        }
        return c;
      });

      setContas(novas);
      setMes(melhorDia.slice(0, 7));
      fecharForm();
      mostrarAviso(
        aplicarNasFuturas
          ? `Parcela "${descricao}" e próximas parcelas pendentes atualizadas!`
          : `Conta "${descricao}" atualizada com sucesso.`,
      );
      return;
    }

    const tipo = f.recorrente ? f.tipoRec : "unica";
    const novas = [...contas];

    if (tipo === "parcelada") {
      const totalParcelas = Math.max(2, parseInt(f.qtd, 10) || 2);
      const grupoId = gerarId();

      for (let i = 0; i < totalParcelas; i++) {
        novas.push({
          id: gerarId(),
          grupoId,
          categoria,
          descricao,
          vencimento: adicionarMeses(vencimento, i),
          melhorDia: adicionarMeses(melhorDia, i),
          valor,
          paga: false,
          tipoRecorrencia: "parcelada",
          parcelaAtual: i + 1,
          totalParcelas,
        });
      }

      const ultimoMes = adicionarMeses(melhorDia, totalParcelas - 1).slice(
        0,
        7,
      );
      mostrarAviso(
        `Parcelamento "${descricao}" adicionado em ${totalParcelas}x (até ${formatarMesAno(
          ultimoMes,
        )}).`,
      );
    } else if (tipo === "fixa") {
      novas.push({
        id: gerarId(),
        grupoId: gerarId(),
        categoria,
        descricao,
        vencimento,
        melhorDia,
        valor,
        paga: false,
        tipoRecorrencia: "fixa",
      });
      mostrarAviso(
        `Conta fixa "${descricao}" adicionada. Ao pagá-la, a próxima será criada automaticamente.`,
      );
    } else {
      novas.push({
        id: gerarId(),
        categoria,
        descricao,
        vencimento,
        melhorDia,
        valor,
        paga: false,
        tipoRecorrencia: "unica",
      });
      mostrarAviso(`Conta "${descricao}" adicionada com sucesso.`);
    }

    setContas(novas);
    setMes(melhorDia.slice(0, 7));
    fecharForm();
  }

  /* ---------- entradas (salário e outras rendas) ---------- */
  function setCampoR(campo, valor) {
    setFr((anterior) => {
      const proximo = { ...anterior, [campo]: valor };
      if ((campo === "dia1" || campo === "dia2") && !anterior.mesSeguinteManual) {
        const d1 = parseInt(proximo.dia1, 10);
        const d2 = parseInt(proximo.dia2, 10);
        if (diaValido(d1) && diaValido(d2)) {
          proximo.mesSeguinte = d2 < d1;
        }
      }
      return proximo;
    });
  }

  function alternarMesSeguinte(v) {
    setFr((a) => ({ ...a, mesSeguinte: v, mesSeguinteManual: true }));
  }

  function alternarFixaRenda(v) {
    setFr((a) => ({
      ...a,
      fixa: v,
      dia:
        v && !a.dia && a.data
          ? String(parseInt(a.data.slice(8, 10), 10))
          : a.dia,
    }));
  }

  function abrirNovaRenda() {
    setRendaEdicao(null);
    setFr(formRendaVazio());
    setFormRendaAberto(true);
  }

  function iniciarEdicaoRenda(oc) {
    const r = oc.renda;
    if (r.salarioGrupoId) {
      const compAlvo = oc.competencia || mes;
      const p1 = buscarParcelaSalario(rendas, r.salarioGrupoId, 1, compAlvo);
      const mesPag2 = r.mesSeguinte ? proximoMes(compAlvo) : compAlvo;
      const p2 = buscarParcelaSalario(rendas, r.salarioGrupoId, 2, mesPag2);

      const total =
        r.salarioTotal ||
        arred((p1 ? Number(p1.valor) : 0) + (p2 ? Number(p2.valor) : 0));
      const pct =
        p1 && p1.salarioPct
          ? p1.salarioPct
          : total > 0 && p1
            ? arred((Number(p1.valor) / total) * 100)
            : 40;

      setRendaEdicao({
        id: r.id,
        grupoId: r.salarioGrupoId,
        compAlvo,
      });
      setFr({
        ...formRendaVazio(),
        modo: "dividido",
        descricao: r.salarioBaseNome || r.descricao.replace(/\s*\([^)]*\)$/, ""),
        total: String(total).replace(".", ","),
        pct: String(pct).replace(".", ","),
        dia1: String(p1 ? p1.dia : r.dia1 || 20),
        dia2: String(p2 ? p2.dia : r.dia2 || 5),
        mesSeguinte: Boolean(r.mesSeguinte),
        mesSeguinteManual: true,
      });
      setFormRendaAberto(true);
      return;
    }

    setRendaEdicao({ id: r.id });
    setFr({
      ...formRendaVazio(),
      modo: "simples",
      descricao: r.descricao,
      valor: String(r.valor).replace(".", ","),
      data: oc.data,
      fixa: r.tipo === "fixa",
      dia: String(
        r.tipo === "fixa" ? r.dia : parseInt(oc.data.slice(8, 10), 10),
      ),
    });
    setFormRendaAberto(true);
  }

  function fecharFormRenda() {
    setFormRendaAberto(false);
    setRendaEdicao(null);
    setFr(formRendaVazio());
  }

  function salvarRenda() {
    const descricao = fr.descricao.trim();
    const editandoDividido = Boolean(rendaEdicao && rendaEdicao.grupoId);

    /* ----- salário dividido em duas parcelas (criação ou edição) ----- */
    if ((!rendaEdicao && fr.modo === "dividido") || editandoDividido) {
      const div = calcularDivisao(fr);
      const d1 = parseInt(fr.dia1, 10);
      const d2 = parseInt(fr.dia2, 10);
      if (!descricao || !div || !diaValido(d1) || !diaValido(d2)) {
        Alert.alert(
          "Campos obrigatórios",
          "Preencha a descrição, o salário total, a porcentagem da 1ª parcela (entre 0 e 100) e os dois dias de recebimento (1 a 31).",
        );
        return;
      }

      if (editandoDividido) {
        const compAlvo = rendaEdicao.compAlvo || mes;
        const mesPag2 = fr.mesSeguinte ? proximoMes(compAlvo) : compAlvo;
        setRendas((anterior) =>
          editarSalarioDividido(anterior, rendaEdicao.grupoId, compAlvo, {
            descricao,
            total: fr.total,
            pct: fr.pct,
            dia1: d1,
            dia2: d2,
            mesSeguinte: fr.mesSeguinte,
          }),
        );
        fecharFormRenda();
        mostrarAviso(
          `Salário atualizado a partir de ${formatarMesAno(
            compAlvo,
          )}: ${formatarMoeda(div.v1)} em ${formatarData(
            dataNoMes(compAlvo, d1),
          )} e ${formatarMoeda(div.v2)} em ${formatarData(
            dataNoMes(mesPag2, d2),
          )}.`,
        );
        return;
      }

      const mesPag2 = fr.mesSeguinte ? proximoMes(mes) : mes;
      const novasParcelas = criarParSalarioDividido({
        descricao,
        total: fr.total,
        pct: fr.pct,
        dia1: d1,
        dia2: d2,
        mesSeguinte: fr.mesSeguinte,
        competenciaInicio: mes,
        incluirMesAnterior: fr.mesSeguinte && fr.incluirMesAnterior,
      });

      setRendas((anterior) => [...anterior, ...novasParcelas]);
      fecharFormRenda();
      mostrarAviso(
        `Salário de ${formatarMesAno(mes)} cadastrado: ${formatarMoeda(
          div.v1,
        )} em ${formatarData(dataNoMes(mes, d1))} e ${formatarMoeda(
          div.v2,
        )} em ${formatarData(dataNoMes(mesPag2, d2))}.`,
      );
      return;
    }

    /* ----- entrada simples (única ou mensal) ----- */
    const valor = parseFloat(String(fr.valor).replace(",", "."));
    const dia = parseInt(fr.dia, 10);
    const original = rendaEdicao
      ? rendas.find((r) => r.id === rendaEdicao.id)
      : null;

    if (rendaEdicao && !original) {
      fecharFormRenda();
      return;
    }

    const fixa = fr.fixa;
    if (!descricao || !(valor > 0) || (fixa ? !diaValido(dia) : !fr.data)) {
      Alert.alert(
        "Campos obrigatórios",
        fixa
          ? "Preencha a descrição, um valor maior que zero e o dia do mês (1 a 31)."
          : "Preencha a descrição, um valor maior que zero e a data de recebimento.",
      );
      return;
    }

    if (!original) {
      const nova = fixa
        ? novaRendaFixa(descricao, valor, dia, mes)
        : {
            id: gerarId(),
            descricao,
            valor,
            tipo: "unica",
            data: fr.data,
            dia: 1,
            inicio: "",
            fim: null,
            recebidas: {},
          };
      setRendas((anterior) => [...anterior, nova]);
      if (!fixa) setMes(fr.data.slice(0, 7));
      fecharFormRenda();
      mostrarAviso(
        fixa
          ? `Entrada mensal "${descricao}" adicionada (todo dia ${dia}, a partir de ${formatarMesAno(
              mes,
            )}).`
          : `Entrada "${descricao}" adicionada.`,
      );
      return;
    }

    if (original.tipo === "fixa") {
      setRendas(
        editarRendaFixa(rendas, original, mes, { descricao, valor, dia }),
      );
    } else if (fixa) {
      setRendas(
        rendas.map((r) =>
          r.id === original.id
            ? {
                ...r,
                descricao,
                valor,
                tipo: "fixa",
                dia,
                inicio: original.data.slice(0, 7),
                fim: null,
                data: "",
              }
            : r,
        ),
      );
    } else {
      const mudouMes = fr.data.slice(0, 7) !== original.data.slice(0, 7);
      setRendas(
        rendas.map((r) =>
          r.id === original.id
            ? {
                ...r,
                descricao,
                valor,
                data: fr.data,
                recebidas: mudouMes ? {} : r.recebidas,
              }
            : r,
        ),
      );
      if (mudouMes) setMes(fr.data.slice(0, 7));
    }
    fecharFormRenda();
    mostrarAviso(`Entrada "${descricao}" atualizada.`);
  }

  function alternarRecebida(oc) {
    setRendas((anterior) =>
      anterior.map((r) => {
        if (r.id !== oc.renda.id) return r;
        const rec = { ...(r.recebidas || {}) };
        rec[mes] = !rec[mes];
        return { ...r, recebidas: rec };
      }),
    );
  }

  function excluirRenda(oc) {
    const r = oc.renda;
    if (r.salarioGrupoId) {
      const compAlvo = oc.competencia || mes;
      const nome = r.salarioBaseNome || r.descricao;
      const d1 = r.dia1 || r.dia;
      const d2 = r.dia2 || r.dia;
      const mesPag2 = r.mesSeguinte ? proximoMes(compAlvo) : compAlvo;
      Alert.alert(
        "Excluir salário dividido",
        `Excluir "${nome}" a partir da competência de ${formatarMesAno(
          compAlvo,
        )}? Isso encerra a 1ª parcela em ${formatarData(
          dataNoMes(compAlvo, d1),
        )} e a 2ª parcela em ${formatarData(
          dataNoMes(mesPag2, d2),
        )} em diante. Parcelas de competências anteriores são mantidas.`,
        [
          { text: "Cancelar", style: "cancel" },
          {
            text: "Excluir",
            style: "destructive",
            onPress: () => {
              if (rendaEdicao && rendaEdicao.grupoId === r.salarioGrupoId) {
                fecharFormRenda();
              }
              setRendas((anterior) =>
                encerrarSalarioDividido(anterior, r.salarioGrupoId, compAlvo),
              );
            },
          },
        ],
      );
      return;
    }

    const fixa = r.tipo === "fixa";
    Alert.alert(
      "Excluir entrada",
      fixa
        ? `Excluir "${r.descricao}" de ${formatarMesAno(
            mes,
          )} em diante? Os meses anteriores continuam como estão.`
        : `Excluir "${r.descricao}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: () => {
            if (rendaEdicao && rendaEdicao.id === r.id) fecharFormRenda();
            setRendas((anterior) =>
              fixa
                ? encerrarRendaFixa(anterior, r, mes)
                : anterior.filter((x) => x.id !== r.id),
            );
          },
        },
      ],
    );
  }

  /* ---------- ações da lista ---------- */
  function alternarStatus(id) {
    const alvo = contas.find((c) => c.id === id);
    if (!alvo) return;

    const marcandoComoPaga = !alvo.paga;
    const novas = contas.map((c) => (c.id === id ? { ...c, paga: !c.paga } : c));

    if (marcandoComoPaga && alvo.tipoRecorrencia === "fixa") {
      const proxVencimento = adicionarMeses(alvo.vencimento, 1);
      const proxMelhorDia = adicionarMeses(alvo.melhorDia, 1);
      const proxMes = proxMelhorDia.slice(0, 7);

      const jaExiste = novas.some((c) => {
        const ref = c.melhorDia || c.vencimento;
        return c.grupoId && c.grupoId === alvo.grupoId && ref.startsWith(proxMes);
      });

      if (!jaExiste) {
        novas.push({
          id: gerarId(),
          grupoId: alvo.grupoId,
          categoria: alvo.categoria,
          descricao: alvo.descricao,
          vencimento: proxVencimento,
          melhorDia: proxMelhorDia,
          valor: alvo.valor,
          paga: false,
          tipoRecorrencia: "fixa",
        });
        mostrarAviso(
          `Conta paga! Próxima fatura de "${alvo.descricao}" lançada em ${formatarMesAno(
            proxMes,
          )}.`,
        );
      }
    }

    setContas(novas);
  }

  function excluirConta(conta) {
    Alert.alert("Excluir conta", `Excluir "${conta.descricao}"?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          if (conta.id === edicaoId) fecharForm();
          setContas((anterior) => anterior.filter((c) => c.id !== conta.id));
        },
      },
    ]);
  }

  /* ---------- backup ---------- */
  function gerarBackupJson() {
    return JSON.stringify(
      {
        app: "Minhas Contas",
        versao: 3,
        exportadoEm: new Date().toISOString(),
        criterioOrdenacao: ordem,
        contas,
        rendas,
      },
      null,
      2,
    );
  }

  async function compartilharBackup() {
    if (contas.length === 0 && rendas.length === 0) {
      Alert.alert(
        "Sem dados",
        "Cadastre pelo menos uma conta ou entrada antes.",
      );
      return;
    }
    try {
      await Share.share({
        title: "Minhas Contas - Backup",
        message: gerarBackupJson(),
      });
    } catch (e) {}
  }

  async function copiarBackup() {
    if (contas.length === 0 && rendas.length === 0) {
      Alert.alert(
        "Sem dados",
        "Cadastre pelo menos uma conta ou entrada antes.",
      );
      return;
    }
    await Clipboard.setStringAsync(gerarBackupJson());
    setPainel(null);
    mostrarAviso("Código do backup copiado! Cole no WhatsApp, Drive ou Notas.");
  }

  function processarJson(texto) {
    try {
      const json = JSON.parse(texto);
      const listaBruta = Array.isArray(json)
        ? json
        : json && Array.isArray(json.contas)
          ? json.contas
          : json && Array.isArray(json.rendas)
            ? []
            : null;

      if (!listaBruta) {
        Alert.alert(
          "Backup inválido",
          "Não encontramos uma lista de contas reconhecida.",
        );
        setPainel(null);
        return;
      }

      const validas = normalizarContasImportadas(listaBruta);
      const rendasImp =
        !Array.isArray(json) && Array.isArray(json.rendas)
          ? normalizarRendasImportadas(json.rendas)
          : null;

      if (validas.length === 0 && (!rendasImp || rendasImp.length === 0)) {
        Alert.alert(
          "Backup vazio",
          "Nenhuma conta ou entrada válida neste backup.",
        );
        setPainel(null);
        return;
      }

      setImportacao({
        lista: validas,
        rendas: rendasImp,
        data: !Array.isArray(json) ? json.exportadoEm : null,
      });
      setPainel("importar");
    } catch (e) {
      Alert.alert(
        "Erro ao ler o backup",
        "Verifique se o arquivo ou texto está completo.",
      );
      setPainel(null);
    }
  }

  async function importarArquivo() {
    setPainel(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "text/plain", "*/*"],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets || !res.assets[0]) return;
      const resposta = await fetch(res.assets[0].uri);
      const texto = await resposta.text();
      processarJson(texto);
    } catch (e) {
      Alert.alert("Erro", "Não foi possível abrir o arquivo selecionado.");
    }
  }

  function confirmarCola() {
    const bruto = textoCola.trim();
    if (!bruto) {
      Alert.alert("Backup", "Cole o texto do backup antes de carregar.");
      return;
    }
    processarJson(bruto);
  }

  function mesclarImportacao() {
    if (!importacao) return;

    const ids = new Set(contas.map((c) => c.id));
    const novas = [...contas];
    let adicionadas = 0;
    importacao.lista.forEach((c) => {
      if (!ids.has(c.id)) {
        novas.push(c);
        ids.add(c.id);
        adicionadas++;
      }
    });
    setContas(novas);

    let rendasAdicionadas = 0;
    if (importacao.rendas) {
      const idsR = new Set(rendas.map((r) => r.id));
      const novasR = [...rendas];
      importacao.rendas.forEach((r) => {
        if (!idsR.has(r.id)) {
          novasR.push(r);
          idsR.add(r.id);
          rendasAdicionadas++;
        }
      });
      setRendas(novasR);
    }

    setImportacao(null);
    setPainel(null);

    const total = adicionadas + rendasAdicionadas;
    mostrarAviso(
      total > 0
        ? `${adicionadas} ${
            adicionadas === 1 ? "conta nova" : "contas novas"
          } e ${rendasAdicionadas} ${
            rendasAdicionadas === 1 ? "entrada nova" : "entradas novas"
          } importadas com sucesso!`
        : "Tudo neste backup já estava cadastrado.",
    );
  }

  function substituirImportacao() {
    if (!importacao) return;
    if (edicaoId) fecharForm();
    if (rendaEdicao) fecharFormRenda();
    setContas([...importacao.lista]);
    if (importacao.rendas) setRendas([...importacao.rendas]);
    mostrarAviso(
      `Backup restaurado! ${resumoImportacao(importacao)} carregadas.`,
    );
    setImportacao(null);
    setPainel(null);
  }

  function fecharPainel() {
    setPainel(null);
    setImportacao(null);
  }

  /* ---------- renderização ---------- */
  const cabecalho = (
    <View>
      {/* HERO DO MÊS */}
      <View style={st.hero}>
        <View style={st.heroTopo}>
          <View style={{ flex: 1 }}>
            <Text style={st.heroSub}>PLANEJAMENTO MENSAL</Text>
            <View style={st.heroTituloRow}>
              <Text style={st.heroTitulo}>{formatarMesAno(mes)}</Text>
              {ehMesAtual && (
                <View style={st.tagAtual}>
                  <Text style={st.tagAtualTxt}>Mês atual</Text>
                </View>
              )}
            </View>
          </View>
          <View style={st.heroBotoes}>
            <TouchableOpacity
              style={st.btnTema}
              onPress={alternarTema}
              accessibilityLabel="Alternar tema claro ou escuro"
            >
              <Text style={st.btnTemaTxt}>{escuro ? "☀ Claro" : "☾ Escuro"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={st.btnBackupTopo}
              onPress={() => setPainel("menu")}
            >
              <Text style={st.btnBackupTopoTxt}>⇄ Backup</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={st.heroControles}>
          <TouchableOpacity style={st.btnMes} onPress={() => alterarMes(-1)}>
            <Text style={st.btnMesTxt}>← Anterior</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.btnMes} onPress={() => alterarMes(1)}>
            <Text style={st.btnMesTxt}>Próximo →</Text>
          </TouchableOpacity>
          {!ehMesAtual && (
            <TouchableOpacity
              style={[st.btnMes, { backgroundColor: "#3b82f6" }]}
              onPress={() => setMes(obterMesAtual())}
            >
              <Text style={st.btnMesTxt}>Mês atual</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={st.progressoBox}>
          <View style={st.progressoTopo}>
            <Text style={st.progressoTxt}>Progresso de quitação do mês</Text>
            <Text style={st.progressoPct}>{percentual}% pago</Text>
          </View>
          <View style={st.trilha}>
            <View style={[st.barra, { width: `${percentual}%` }]} />
          </View>
        </View>
      </View>

      {/* KPIs */}
      <View style={st.kpiGrid}>
        <KpiCard
          rotulo="Saldo previsto do mês"
          valor={formatarMoeda(saldoPrevisto)}
          estilo={
            saldoPrevisto < 0
              ? {
                  backgroundColor: cores.btnExcluirBg,
                  borderColor: "rgba(225,29,72,0.35)",
                }
              : {
                  backgroundColor: cores.kpiPagoBg,
                  borderColor: cores.kpiPagoBorda,
                }
          }
          corValor={saldoPrevisto < 0 ? cores.btnExcluirTxt : cores.kpiPagoValor}
        />
        <View style={st.kpiLinha}>
          <KpiCard
            compacto
            rotulo="Entradas no mês"
            valor={formatarMoeda(entradasTotal)}
            estilo={{
              flex: 1,
              backgroundColor: cores.kpiPagoBg,
              borderColor: cores.kpiPagoBorda,
            }}
            corValor={cores.kpiPagoValor}
          />
          <KpiCard
            compacto
            rotulo="Contas do mês"
            valor={formatarMoeda(totalGeral)}
            estilo={{
              flex: 1,
              backgroundColor: cores.kpiPendBg,
              borderColor: cores.kpiPendBorda,
            }}
            corValor={cores.kpiPendValor}
          />
        </View>
        <View style={st.kpiLinha}>
          <KpiCard
            compacto
            rotulo="A pagar"
            valor={formatarMoeda(totalPendente)}
            estilo={{
              flex: 1,
              backgroundColor: cores.kpiTotalBg,
              borderColor: cores.kpiTotalBorda,
            }}
            corValor={cores.kpiTotalValor}
          />
          <KpiCard
            compacto
            rotulo="Já pago"
            valor={formatarMoeda(totalPago)}
            estilo={{
              flex: 1,
              backgroundColor: cores.kpiTotalBg,
              borderColor: cores.kpiTotalBorda,
            }}
            corValor={cores.kpiTotalValor}
          />
        </View>
      </View>

      {/* ABAS PRINCIPAIS */}
      <View style={st.abasBarra}>
        {[
          ["contas", "Contas"],
          ["entradas", "Entradas"],
          ["fluxo", "Fluxo"],
        ].map(([chave, rotulo]) => (
          <TouchableOpacity
            key={chave}
            style={[st.abaBtn, aba === chave && st.abaBtnAtivo]}
            onPress={() => mudarAba(chave)}
          >
            <Text style={[st.abaTxt, aba === chave && st.abaTxtAtivo]}>
              {rotulo}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {aba === "contas" && (
        <View style={st.listaTopo}>
          <View style={st.contadorLinha}>
            <Text style={st.contador}>
              {contasDoMes.length}{" "}
              {contasDoMes.length === 1 ? "conta" : "contas"} neste mês
            </Text>
            {exibidas.length > 0 && (
              <TouchableOpacity style={st.btnTodas} onPress={alternarTodas}>
                <Text style={st.btnTodasTxt}>
                  {todasAbertas ? "▲ Recolher tudo" : "▼ Expandir tudo"}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={st.segmento}>
            {[
              ["todas", "Todas"],
              ["pendentes", "Pendentes"],
              ["pagas", "Pagas"],
            ].map(([chave, rotulo]) => (
              <TouchableOpacity
                key={chave}
                style={[st.segBtn, filtro === chave && st.segBtnAtivo]}
                onPress={() => setFiltro(chave)}
              >
                <Text style={[st.segTxt, filtro === chave && st.segTxtAtivo]}>
                  {rotulo}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={st.ordemRow}>
            <Text style={st.ordemLabel}>Organizar:</Text>
            {[
              ["vencimento", "Vencimento"],
              ["melhorDia", "Melhor dia"],
            ].map(([chave, rotulo]) => (
              <TouchableOpacity
                key={chave}
                style={[st.ordemChip, ordem === chave && st.ordemChipAtivo]}
                onPress={() => setOrdem(chave)}
              >
                <Text
                  style={[st.ordemChipTxt, ordem === chave && { color: "#fff" }]}
                >
                  {rotulo}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {aba === "entradas" && (
        <View style={st.listaTopo}>
          <View style={st.contadorLinha}>
            <Text style={st.contador}>
              Recebido {formatarMoeda(recebidoTotal)} de{" "}
              {formatarMoeda(entradasTotal)}
            </Text>
            {ocorrencias.length > 0 && (
              <TouchableOpacity style={st.btnTodas} onPress={alternarTodas}>
                <Text style={st.btnTodasTxt}>
                  {todasAbertas ? "▲ Recolher tudo" : "▼ Expandir tudo"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {aba === "fluxo" && (
        <View style={st.listaTopo}>
          <Text style={st.contador}>Fluxo de caixa do mês</Text>

          {fluxo.eventos.length > 0 && (
            <View
              style={[
                st.fluxoResumo,
                fluxo.primeiroNegativo ? st.fluxoResumoNeg : st.fluxoResumoOk,
              ]}
            >
              <Text
                style={[
                  st.fluxoResumoTxt,
                  fluxo.primeiroNegativo ? st.fluxoSaldoNeg : st.fluxoSaldoPos,
                ]}
              >
                {fluxo.primeiroNegativo
                  ? `⚠ O saldo fica negativo a partir de ${formatarData(
                      fluxo.primeiroNegativo.data,
                    ).slice(0, 5)}. Menor saldo: ${formatarMoeda(
                      fluxo.menorSaldo.saldo,
                    )} (em ${formatarData(fluxo.menorSaldo.data).slice(0, 5)}).`
                  : `✓ O saldo nunca fica negativo neste mês. Sobra no fim: ${formatarMoeda(
                      fluxo.saldoFinal,
                    )}.`}
              </Text>
            </View>
          )}

          <View style={st.ordemRow}>
            <Text style={st.ordemLabel}>Data das contas:</Text>
            {[
              ["vencimento", "Vencimento"],
              ["melhorDia", "Melhor dia"],
            ].map(([chave, rotulo]) => (
              <TouchableOpacity
                key={chave}
                style={[st.ordemChip, ordem === chave && st.ordemChipAtivo]}
                onPress={() => setOrdem(chave)}
              >
                <Text
                  style={[st.ordemChipTxt, ordem === chave && { color: "#fff" }]}
                >
                  {rotulo}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={st.fluxoNota}>
            O saldo começa em R$ 0,00 no dia 1 e soma entradas e contas na ordem
            real das datas. No mesmo dia, a entrada entra antes das contas.
          </Text>
        </View>
      )}
    </View>
  );

  const textoVazio =
    aba === "entradas"
      ? "Nenhuma entrada neste mês. Toque em “+ Nova entrada” para cadastrar seu salário ou outras rendas."
      : aba === "fluxo"
        ? "Cadastre contas e entradas para ver o fluxo do mês."
        : contasDoMes.length > 0 && filtro !== "todas"
          ? filtro === "pendentes"
            ? "Parabéns! Nenhuma conta pendente neste mês."
            : "Nenhuma conta marcada como paga neste mês ainda."
          : "Nenhuma conta cadastrada para este mês.";

  const dadosLista =
    aba === "contas" ? exibidas : aba === "entradas" ? ocorrencias : fluxo.eventos;

  const editandoDividido = Boolean(rendaEdicao && rendaEdicao.grupoId);
  const modoDividido = (!rendaEdicao && fr.modo === "dividido") || editandoDividido;
  const previa = calcularDivisao(fr);
  const rendaOriginal = rendaEdicao
    ? rendas.find((r) => r.id === rendaEdicao.id)
    : null;
  const compPrevia = editandoDividido ? rendaEdicao.compAlvo || mes : mes;
  const d1Num = parseInt(fr.dia1, 10);
  const d2Num = parseInt(fr.dia2, 10);
  const mesPag2Previa = fr.mesSeguinte ? proximoMes(compPrevia) : compPrevia;

  return (
    <SafeAreaView style={st.tela} edges={["top", "left", "right"]}>
      <StatusBar
        barStyle={escuro ? "light-content" : "dark-content"}
        backgroundColor={cores.bg}
      />

      <FlatList
        data={dadosLista}
        keyExtractor={(item) => (aba === "contas" ? item.id : item.key)}
        extraData={abertos}
        ListHeaderComponent={cabecalho}
        ListEmptyComponent={<Text style={st.vazio}>{textoVazio}</Text>}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        renderItem={({ item }) => {
          if (aba === "contas") {
            return (
              <ContaItem
                conta={item}
                aberta={!!abertos[item.id]}
                onToggle={() => alternarAberta(item.id)}
                editando={item.id === edicaoId}
                onEditar={() => iniciarEdicao(item)}
                onPagar={() => alternarStatus(item.id)}
                onExcluir={() => excluirConta(item)}
              />
            );
          }
          if (aba === "entradas") {
            return (
              <RendaItem
                ocorrencia={item}
                aberta={!!abertos[item.key]}
                onToggle={() => alternarAberta(item.key)}
                onEditar={() => iniciarEdicaoRenda(item)}
                onReceber={() => alternarRecebida(item)}
                onExcluir={() => excluirRenda(item)}
              />
            );
          }
          return <FluxoItem evento={item} />;
        }}
      />

      <TouchableOpacity
        style={[
          st.fab,
          aba === "entradas" && {
            backgroundColor: "#10b981",
            shadowColor: "#10b981",
          },
        ]}
        onPress={aba === "entradas" ? abrirNovaRenda : abrirNovo}
        activeOpacity={0.85}
      >
        <Text style={st.fabTxt}>
          {aba === "entradas" ? "+ Nova entrada" : "+ Nova conta"}
        </Text>
      </TouchableOpacity>

      {!!aviso && (
        <View style={st.toast} pointerEvents="none">
          <Text style={st.toastTxt}>{aviso}</Text>
        </View>
      )}

      {/* ================= MODAL DO FORMULÁRIO DE CONTAS ================= */}
      <Modal
        visible={formAberto}
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={fecharForm}
      >
        <SafeAreaView style={st.modalTela}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={st.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    st.modalSecao,
                    edicaoId && { color: escuro ? "#fbbf24" : "#b45309" },
                  ]}
                >
                  {edicaoId ? "EDITANDO CONTA" : "CADASTRAR CONTA"}
                </Text>
                <Text style={st.modalTitulo}>Minhas contas</Text>
              </View>
              <TouchableOpacity style={st.btnX} onPress={fecharForm}>
                <Text style={st.btnXTxt}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 20, gap: 16 }}
              keyboardShouldPersistTaps="handled"
            >
              <View>
                <Text style={st.label}>Categoria</Text>
                <View style={st.chips}>
                  {CATEGORIAS.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[st.chip, f.categoria === cat && st.chipAtivo]}
                      onPress={() => setCampo("categoria", cat)}
                    >
                      <Text
                        style={[
                          st.chipTxt,
                          f.categoria === cat && { color: "#fff" },
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View>
                <Text style={st.label}>Descrição</Text>
                <TextInput
                  style={[st.input, st.inputTexto]}
                  value={f.descricao}
                  onChangeText={(t) => setCampo("descricao", t)}
                  placeholder="Ex: Conta de água ou Celular"
                  placeholderTextColor={cores.placeholder}
                />
              </View>

              <View style={{ flexDirection: "row", gap: 12 }}>
                <DateField
                  label="Vencimento"
                  value={f.vencimento}
                  onChange={(v) => setCampo("vencimento", v)}
                />
                <DateField
                  label="Melhor dia"
                  value={f.melhorDia}
                  onChange={(v) => setCampo("melhorDia", v)}
                />
              </View>

              <View>
                <Text style={st.label}>
                  {edicaoParcelada ||
                  (!edicaoId && f.recorrente && f.tipoRec === "parcelada")
                    ? "Valor da parcela (R$)"
                    : "Valor (R$)"}
                </Text>
                <TextInput
                  style={[st.input, st.inputTexto]}
                  value={f.valor}
                  onChangeText={(t) => setCampo("valor", t)}
                  placeholder="0,00"
                  placeholderTextColor={cores.placeholder}
                  keyboardType="decimal-pad"
                />
              </View>

              {!edicaoParcelada && (
                <View style={st.recBox}>
                  <View style={st.recLinha}>
                    <Text style={st.recTitulo}>Conta recorrente</Text>
                    <Switch
                      value={f.recorrente}
                      onValueChange={(v) => setCampo("recorrente", v)}
                      trackColor={{ true: "#3b82f6", false: cores.switchOff }}
                    />
                  </View>

                  {f.recorrente && (
                    <View style={{ gap: 12, marginTop: 12 }}>
                      {!edicaoId && (
                        <View>
                          <Text style={st.label}>Tipo de recorrência</Text>
                          <View style={{ flexDirection: "row", gap: 8 }}>
                            {[
                              ["fixa", "Mensal fixa"],
                              ["parcelada", "Parcelamento"],
                            ].map(([chave, rotulo]) => (
                              <TouchableOpacity
                                key={chave}
                                style={[
                                  st.chip,
                                  { flex: 1, alignItems: "center" },
                                  f.tipoRec === chave && st.chipAtivo,
                                ]}
                                onPress={() => setCampo("tipoRec", chave)}
                              >
                                <Text
                                  style={[
                                    st.chipTxt,
                                    f.tipoRec === chave && { color: "#fff" },
                                  ]}
                                >
                                  {rotulo}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      )}

                      {!edicaoId && f.tipoRec === "parcelada" && (
                        <View>
                          <Text style={st.label}>Em quantas vezes?</Text>
                          <TextInput
                            style={[st.input, st.inputTexto]}
                            value={f.qtd}
                            onChangeText={(t) =>
                              setCampo("qtd", t.replace(/[^0-9]/g, ""))
                            }
                            keyboardType="number-pad"
                            maxLength={3}
                          />
                        </View>
                      )}

                      <Text style={st.dica}>
                        {!edicaoId && f.tipoRec === "parcelada"
                          ? "A conta será lançada neste mês e nos próximos até completar todas as parcelas."
                          : "Ao marcar esta conta como paga, ela será lançada automaticamente para o mês seguinte."}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {edicaoParcelada && (
                <View style={st.edicaoParcelaBox}>
                  <Text style={st.edicaoParcelaInfo}>
                    Editando parcela {contaEmEdicao.parcelaAtual}/
                    {contaEmEdicao.totalParcelas}
                  </Text>
                  <View style={st.recLinha}>
                    <Text style={[st.recTitulo, { flex: 1, paddingRight: 10 }]}>
                      Atualizar valor e dados nas próximas parcelas pendentes
                    </Text>
                    <Switch
                      value={f.aplicarFuturas}
                      onValueChange={(v) => setCampo("aplicarFuturas", v)}
                      trackColor={{ true: "#f59e0b", false: cores.switchOff }}
                    />
                  </View>
                </View>
              )}

              <TouchableOpacity
                style={[st.btnSalvar, edicaoId && { backgroundColor: "#f59e0b" }]}
                onPress={salvar}
                activeOpacity={0.85}
              >
                <Text style={[st.btnSalvarTxt, edicaoId && { color: "#0f172a" }]}>
                  {edicaoId ? "✓ Salvar alterações" : "+ Adicionar conta"}
                </Text>
              </TouchableOpacity>

              {edicaoId && (
                <TouchableOpacity style={st.btnCancelar} onPress={fecharForm}>
                  <Text style={st.btnCancelarTxt}>Cancelar edição</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* ================= MODAL DE ENTRADA (SALÁRIO) ================= */}
      <Modal
        visible={formRendaAberto}
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={fecharFormRenda}
      >
        <SafeAreaView style={st.modalTela}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={st.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    st.modalSecao,
                    rendaEdicao && { color: escuro ? "#fbbf24" : "#b45309" },
                  ]}
                >
                  {editandoDividido
                    ? "EDITANDO SALÁRIO DIVIDIDO"
                    : rendaEdicao
                      ? "EDITANDO ENTRADA"
                      : "CADASTRAR ENTRADA"}
                </Text>
                <Text style={st.modalTitulo}>Salário e outras entradas</Text>
              </View>
              <TouchableOpacity style={st.btnX} onPress={fecharFormRenda}>
                <Text style={st.btnXTxt}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 20, gap: 16 }}
              keyboardShouldPersistTaps="handled"
            >
              {!rendaEdicao && (
                <View>
                  <Text style={st.label}>Tipo de cadastro</Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {[
                      ["simples", "Entrada simples"],
                      ["dividido", "Salário dividido"],
                    ].map(([chave, rotulo]) => (
                      <TouchableOpacity
                        key={chave}
                        style={[
                          st.chip,
                          { flex: 1, alignItems: "center" },
                          fr.modo === chave && st.chipAtivo,
                        ]}
                        onPress={() => setCampoR("modo", chave)}
                      >
                        <Text
                          style={[
                            st.chipTxt,
                            fr.modo === chave && { color: "#fff" },
                          ]}
                        >
                          {rotulo}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {editandoDividido && (
                <View style={st.edicaoParcelaBox}>
                  <Text style={st.edicaoParcelaInfo}>
                    Competência: {formatarMesAno(compPrevia)}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {[mesAnterior(mes), mes].map((compOpcao) => (
                      <TouchableOpacity
                        key={compOpcao}
                        style={[
                          st.chip,
                          { flex: 1, alignItems: "center" },
                          compPrevia === compOpcao && st.chipAtivo,
                        ]}
                        onPress={() =>
                          setRendaEdicao((prev) => ({
                            ...prev,
                            compAlvo: compOpcao,
                          }))
                        }
                      >
                        <Text
                          style={[
                            st.chipTxt,
                            compPrevia === compOpcao && { color: "#fff" },
                          ]}
                        >
                          Ref. {formatarMesCurto(compOpcao)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={st.dica}>
                    A alteração vale a partir do salário de{" "}
                    {formatarMesAno(compPrevia)} em diante. Salários de meses
                    anteriores continuam intactos.
                  </Text>
                </View>
              )}

              <View>
                <Text style={st.label}>Descrição</Text>
                <TextInput
                  style={[st.input, st.inputTexto]}
                  value={fr.descricao}
                  onChangeText={(t) => setCampoR("descricao", t)}
                  placeholder={
                    modoDividido
                      ? "Ex: Salário"
                      : "Ex: Salário, Freela, Aluguel recebido"
                  }
                  placeholderTextColor={cores.placeholder}
                />
              </View>

              {modoDividido ? (
                <>
                  <View>
                    <Text style={st.label}>Salário total (R$)</Text>
                    <TextInput
                      style={[st.input, st.inputTexto]}
                      value={fr.total}
                      onChangeText={(t) => setCampoR("total", t)}
                      placeholder="0,00"
                      placeholderTextColor={cores.placeholder}
                      keyboardType="decimal-pad"
                    />
                  </View>

                  <View style={{ flexDirection: "row", gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.label}>% da 1ª parcela</Text>
                      <TextInput
                        style={[st.input, st.inputTexto]}
                        value={fr.pct}
                        onChangeText={(t) => setCampoR("pct", t)}
                        keyboardType="decimal-pad"
                        maxLength={5}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={st.label}>Dia da 1ª</Text>
                      <TextInput
                        style={[st.input, st.inputTexto]}
                        value={fr.dia1}
                        onChangeText={(t) =>
                          setCampoR("dia1", t.replace(/[^0-9]/g, ""))
                        }
                        keyboardType="number-pad"
                        maxLength={2}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={st.label}>Dia da 2ª</Text>
                      <TextInput
                        style={[st.input, st.inputTexto]}
                        value={fr.dia2}
                        onChangeText={(t) =>
                          setCampoR("dia2", t.replace(/[^0-9]/g, ""))
                        }
                        keyboardType="number-pad"
                        maxLength={2}
                      />
                    </View>
                  </View>

                  <View style={st.recBox}>
                    <View style={st.recLinha}>
                      <Text style={[st.recTitulo, { flex: 1, paddingRight: 10 }]}>
                        2ª parcela cai no mês seguinte
                      </Text>
                      <Switch
                        value={fr.mesSeguinte}
                        onValueChange={alternarMesSeguinte}
                        trackColor={{ true: "#10b981", false: cores.switchOff }}
                      />
                    </View>
                    <Text style={[st.dica, { marginTop: 10 }]}>
                      Ex.: 40% no dia 20/11 e 60% no dia 05/12 fazem parte do
                      mesmo salário de Novembro.
                    </Text>

                    {!rendaEdicao && fr.mesSeguinte && (
                      <View
                        style={[
                          st.recLinha,
                          {
                            marginTop: 12,
                            paddingTop: 12,
                            borderTopWidth: 1,
                            borderTopColor: cores.recBorda,
                          },
                        ]}
                      >
                        <Text
                          style={[st.recTitulo, { flex: 1, paddingRight: 10 }]}
                        >
                          Incluir também a 2ª parcela do salário anterior neste
                          mês
                          {diaValido(d2Num)
                            ? ` (${formatarData(dataNoMes(mes, d2Num)).slice(
                                0,
                                5,
                              )})`
                            : ""}
                        </Text>
                        <Switch
                          value={fr.incluirMesAnterior}
                          onValueChange={(v) =>
                            setCampoR("incluirMesAnterior", v)
                          }
                          trackColor={{
                            true: "#10b981",
                            false: cores.switchOff,
                          }}
                        />
                      </View>
                    )}
                  </View>

                  <Text style={st.dica}>
                    {previa && diaValido(d1Num) && diaValido(d2Num)
                      ? `Salário de ${formatarMesAno(
                          compPrevia,
                        )}:\n• 1ª parcela (${pctTexto(
                          previa.p1,
                        )}%): ${formatarMoeda(previa.v1)} em ${formatarData(
                          dataNoMes(compPrevia, d1Num),
                        )}\n• 2ª parcela (${pctTexto(
                          previa.p2,
                        )}%): ${formatarMoeda(previa.v2)} em ${formatarData(
                          dataNoMes(mesPag2Previa, d2Num),
                        )}${fr.mesSeguinte ? " (mês seguinte)" : ""}`
                      : "Informe o salário total, a porcentagem da 1ª parcela (entre 0 e 100) e os dias de pagamento para ver a divisão."}
                  </Text>
                </>
              ) : (
                <>
                  <View>
                    <Text style={st.label}>Valor (R$)</Text>
                    <TextInput
                      style={[st.input, st.inputTexto]}
                      value={fr.valor}
                      onChangeText={(t) => setCampoR("valor", t)}
                      placeholder="0,00"
                      placeholderTextColor={cores.placeholder}
                      keyboardType="decimal-pad"
                    />
                  </View>

                  {fr.fixa ? (
                    <View>
                      <Text style={st.label}>Dia do mês em que recebe</Text>
                      <TextInput
                        style={[st.input, st.inputTexto]}
                        value={fr.dia}
                        onChangeText={(t) =>
                          setCampoR("dia", t.replace(/[^0-9]/g, ""))
                        }
                        placeholder="Ex: 5"
                        placeholderTextColor={cores.placeholder}
                        keyboardType="number-pad"
                        maxLength={2}
                      />
                    </View>
                  ) : (
                    <DateField
                      label="Data de recebimento"
                      value={fr.data}
                      onChange={(v) => setCampoR("data", v)}
                    />
                  )}

                  {!rendaOriginal || rendaOriginal.tipo === "unica" ? (
                    <View style={st.recBox}>
                      <View style={st.recLinha}>
                        <Text style={st.recTitulo}>Repete todo mês</Text>
                        <Switch
                          value={fr.fixa}
                          onValueChange={alternarFixaRenda}
                          trackColor={{
                            true: "#10b981",
                            false: cores.switchOff,
                          }}
                        />
                      </View>
                      {fr.fixa && (
                        <Text style={[st.dica, { marginTop: 12 }]}>
                          Esta entrada aparece todo mês, no dia informado, a
                          partir de {formatarMesAno(mes)}.
                        </Text>
                      )}
                    </View>
                  ) : (
                    <Text style={st.dica}>
                      Entrada mensal: as alterações valem de{" "}
                      {formatarMesAno(mes)} em diante. Os meses anteriores
                      continuam como estavam.
                    </Text>
                  )}
                </>
              )}

              <TouchableOpacity
                style={[
                  st.btnSalvar,
                  { backgroundColor: rendaEdicao ? "#f59e0b" : "#10b981" },
                ]}
                onPress={salvarRenda}
                activeOpacity={0.85}
              >
                <Text
                  style={[st.btnSalvarTxt, rendaEdicao && { color: "#0f172a" }]}
                >
                  {rendaEdicao ? "✓ Salvar alterações" : "+ Adicionar entrada"}
                </Text>
              </TouchableOpacity>

              {rendaEdicao && (
                <TouchableOpacity
                  style={st.btnCancelar}
                  onPress={fecharFormRenda}
                >
                  <Text style={st.btnCancelarTxt}>Cancelar edição</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* ================= MODAL DE BACKUP ================= */}
      <Modal
        visible={painel !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={fecharPainel}
      >
        <View style={st.overlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={{ width: "100%" }}
          >
            <View style={st.painelBox}>
              {painel === "menu" && (
                <>
                  <Text style={st.painelTag}>BACKUP & DISPOSITIVOS</Text>
                  <Text style={st.painelTitulo}>Salvar ou restaurar contas</Text>
                  <Text style={st.painelDesc}>
                    Compartilhe ou copie o código .json para sincronizar suas
                    contas entre celular e computador.
                  </Text>

                  <TouchableOpacity
                    style={st.btnPainelVerde}
                    onPress={compartilharBackup}
                  >
                    <Text style={st.btnPainelVerdeTxt}>
                      Compartilhar backup
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelAzul}
                    onPress={copiarBackup}
                  >
                    <Text style={st.btnPainelAzulTxt}>Copiar código</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelTracejado}
                    onPress={importarArquivo}
                  >
                    <Text style={st.btnPainelTracejadoTxt}>
                      Importar arquivo .JSON
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelTracejado}
                    onPress={() => {
                      setTextoCola("");
                      setPainel("colar");
                    }}
                  >
                    <Text style={st.btnPainelTracejadoTxt}>
                      Colar texto de backup
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelCancelar}
                    onPress={fecharPainel}
                  >
                    <Text style={st.btnPainelCancelarTxt}>Fechar</Text>
                  </TouchableOpacity>
                </>
              )}

              {painel === "colar" && (
                <>
                  <Text style={st.painelTag}>RESTAURAR POR TEXTO</Text>
                  <Text style={st.painelTitulo}>Colar código do backup</Text>
                  <Text style={st.painelDesc}>
                    Cole abaixo o texto JSON que você salvou no WhatsApp, Drive
                    ou Bloco de Notas:
                  </Text>
                  <TextInput
                    style={st.textarea}
                    value={textoCola}
                    onChangeText={setTextoCola}
                    multiline
                    textAlignVertical="top"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder='{ "app": "Minhas Contas", ... }'
                    placeholderTextColor={cores.placeholder}
                  />
                  <TouchableOpacity
                    style={st.btnPainelVerde}
                    onPress={confirmarCola}
                  >
                    <Text style={st.btnPainelVerdeTxt}>Carregar contas</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelCancelar}
                    onPress={fecharPainel}
                  >
                    <Text style={st.btnPainelCancelarTxt}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              )}

              {painel === "importar" && importacao && (
                <>
                  <Text style={st.painelTag}>RESTAURAR BACKUP .JSON</Text>
                  <Text style={st.painelTitulo}>
                    Backup carregado com sucesso
                  </Text>
                  <Text style={st.painelDesc}>
                    Encontramos {resumoImportacao(importacao)} no backup
                    {importacao.data
                      ? ` (salvo em ${new Date(
                          importacao.data,
                        ).toLocaleDateString("pt-BR")})`
                      : ""}
                    . Como deseja aplicar neste dispositivo?
                  </Text>
                  <TouchableOpacity
                    style={st.btnPainelVerde}
                    onPress={mesclarImportacao}
                  >
                    <Text style={st.btnPainelVerdeTxt}>
                      Mesclar (manter atuais + adicionar novas)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelAzul}
                    onPress={substituirImportacao}
                  >
                    <Text style={st.btnPainelAzulTxt}>
                      Substituir todas as contas deste dispositivo
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={st.btnPainelCancelar}
                    onPress={fecharPainel}
                  >
                    <Text style={st.btnPainelCancelarTxt}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <TemaProvider>
        <MinhasContas />
      </TemaProvider>
    </SafeAreaProvider>
  );
}

/* ============================ TEMA E ESTILOS ============================ */

const PALETAS = {
  claro: {
    bg: "#e6ecf5",
    card: "#ffffff",
    texto: "#0f172a",
    textoSec: "#334155",
    muted: "#64748b",
    subtle: "#f1f5f9",
    segFundo: "#e2e8f0",
    segAtivo: "#ffffff",
    segTxtAtivo: "#2563eb",
    chipFundo: "#f8fafc",
    chipBorda: "#cbd5e1",
    chipTxt: "#334155",
    vazioFundo: "rgba(241,245,249,0.7)",
    vazioBorda: "#cbd5e1",

    kpiRotulo: "#334155",
    kpiPendBg: "#dbeafe",
    kpiPendBorda: "#bfdbfe",
    kpiPendValor: "#1d4ed8",
    kpiPagoBg: "#d1fae5",
    kpiPagoBorda: "#a7f3d0",
    kpiPagoValor: "#047857",
    kpiTotalBg: "#ede9fe",
    kpiTotalBorda: "#ddd6fe",
    kpiTotalValor: "#4338ca",

    itemValor: "#2563eb",
    itemValorPago: "#059669",
    btnEditarBg: "#eff6ff",
    btnEditarTxt: "#2563eb",
    btnPagarBg: "#d1fae5",
    btnPagarTxt: "#059669",
    btnReabrirBg: "#e2e8f0",
    btnReabrirTxt: "#334155",
    btnExcluirBg: "#ffe4e6",
    btnExcluirTxt: "#e11d48",

    modalBg: "#f1f5f9",
    modalBorda: "#e2e8f0",
    modalSecao: "#2563eb",
    modalTitulo: "#0f172a",
    label: "#334155",
    btnXBg: "#e2e8f0",
    btnXTxt: "#0f172a",
    inputBg: "#ffffff",
    inputBorda: "#cbd5e1",
    inputTxt: "#0f172a",
    placeholder: "#94a3b8",
    recBg: "#ffffff",
    recBorda: "#e2e8f0",
    recTitulo: "#0f172a",
    dicaBg: "#f1f5f9",
    dicaTxt: "#64748b",
    edicaoInfo: "#92400e",
    cancelarBg: "#e2e8f0",
    cancelarBorda: "#cbd5e1",
    cancelarTxt: "#334155",
    switchOff: "#cbd5e1",

    painelBg: "#ffffff",
    painelBorda: "rgba(5,150,105,0.4)",
    painelTag: "#059669",
    painelTitulo: "#0f172a",
    painelDescBg: "#f1f5f9",
    painelDescTxt: "#334155",
    textareaBg: "#f8fafc",
    textareaTxt: "#0f172a",
    textareaBorda: "#cbd5e1",
    painelAzulBg: "rgba(59,130,246,0.12)",
    painelAzulBorda: "rgba(37,99,235,0.35)",
    painelAzulTxt: "#2563eb",
    tracBg: "rgba(148,163,184,0.12)",
    tracBorda: "#94a3b8",
    tracTxt: "#334155",
    painelCancBg: "rgba(148,163,184,0.16)",
    painelCancTxt: "#64748b",
  },

  escuro: {
    bg: "#0b1220",
    card: "#1e293b",
    texto: "#f8fafc",
    textoSec: "#cbd5e1",
    muted: "#94a3b8",
    subtle: "#0f172a",
    segFundo: "#1e293b",
    segAtivo: "#334155",
    segTxtAtivo: "#93c5fd",
    chipFundo: "#1e293b",
    chipBorda: "#334155",
    chipTxt: "#cbd5e1",
    vazioFundo: "rgba(30,41,59,0.6)",
    vazioBorda: "#334155",

    kpiRotulo: "#cbd5e1",
    kpiPendBg: "rgba(59,130,246,0.16)",
    kpiPendBorda: "rgba(96,165,250,0.35)",
    kpiPendValor: "#93c5fd",
    kpiPagoBg: "rgba(16,185,129,0.16)",
    kpiPagoBorda: "rgba(52,211,153,0.35)",
    kpiPagoValor: "#6ee7b7",
    kpiTotalBg: "rgba(99,102,241,0.18)",
    kpiTotalBorda: "rgba(165,180,252,0.35)",
    kpiTotalValor: "#a5b4fc",

    itemValor: "#60a5fa",
    itemValorPago: "#34d399",
    btnEditarBg: "rgba(59,130,246,0.18)",
    btnEditarTxt: "#93c5fd",
    btnPagarBg: "rgba(16,185,129,0.18)",
    btnPagarTxt: "#34d399",
    btnReabrirBg: "rgba(148,163,184,0.16)",
    btnReabrirTxt: "#cbd5e1",
    btnExcluirBg: "rgba(225,29,72,0.16)",
    btnExcluirTxt: "#fb7185",

    modalBg: "#0f172a",
    modalBorda: "rgba(148,163,184,0.16)",
    modalSecao: "#60a5fa",
    modalTitulo: "#ffffff",
    label: "#cbd5e1",
    btnXBg: "#1e293b",
    btnXTxt: "#f8fafc",
    inputBg: "#1e293b",
    inputBorda: "rgba(148,163,184,0.22)",
    inputTxt: "#f8fafc",
    placeholder: "#64748b",
    recBg: "rgba(30,41,59,0.8)",
    recBorda: "rgba(148,163,184,0.16)",
    recTitulo: "#f1f5f9",
    dicaBg: "rgba(15,23,42,0.5)",
    dicaTxt: "#94a3b8",
    edicaoInfo: "#fde68a",
    cancelarBg: "rgba(148,163,184,0.14)",
    cancelarBorda: "rgba(148,163,184,0.25)",
    cancelarTxt: "#e2e8f0",
    switchOff: "#475569",

    painelBg: "#172038",
    painelBorda: "rgba(52,211,153,0.4)",
    painelTag: "#34d399",
    painelTitulo: "#ffffff",
    painelDescBg: "rgba(15,23,42,0.6)",
    painelDescTxt: "#cbd5e1",
    textareaBg: "#1e293b",
    textareaTxt: "#e2e8f0",
    textareaBorda: "rgba(148,163,184,0.3)",
    painelAzulBg: "rgba(59,130,246,0.18)",
    painelAzulBorda: "rgba(96,165,250,0.35)",
    painelAzulTxt: "#93c5fd",
    tracBg: "rgba(148,163,184,0.12)",
    tracBorda: "rgba(148,163,184,0.35)",
    tracTxt: "#e2e8f0",
    painelCancBg: "rgba(148,163,184,0.12)",
    painelCancTxt: "#94a3b8",
  },
};

const ThemeContext = createContext(null);

function useTema() {
  return useContext(ThemeContext);
}

function TemaProvider({ children }) {
  const sistema = useColorScheme();
  const [escolhido, setEscolhido] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((v) => {
        if (v === "claro" || v === "escuro") setEscolhido(v);
      })
      .catch(() => {});
  }, []);

  const escuro = escolhido ? escolhido === "escuro" : sistema === "dark";
  const cores = escuro ? PALETAS.escuro : PALETAS.claro;
  const st = useMemo(() => criarEstilos(cores), [escuro]);

  const valor = useMemo(() => {
    const alternarTema = () => {
      const novo = escuro ? "claro" : "escuro";
      setEscolhido(novo);
      AsyncStorage.setItem(THEME_STORAGE_KEY, novo).catch(() => {});
    };
    return { cores, st, escuro, alternarTema };
  }, [escuro, st]);

  return <ThemeContext.Provider value={valor}>{children}</ThemeContext.Provider>;
}

function criarEstilos(k) {
  return StyleSheet.create({
    tela: { flex: 1, backgroundColor: k.bg },

    /* Hero */
    hero: {
      backgroundColor: "#1e1b4b",
      borderRadius: 16,
      padding: 18,
      marginBottom: 16,
    },
    heroTopo: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
    heroBotoes: { flexDirection: "row", gap: 8 },
    heroSub: {
      color: "#93c5fd",
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1,
    },
    heroTituloRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 4,
    },
    heroTitulo: { color: "#fff", fontSize: 22, fontWeight: "800" },
    tagAtual: {
      backgroundColor: "rgba(16,185,129,0.22)",
      borderColor: "rgba(52,211,153,0.45)",
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 2,
      borderRadius: 999,
    },
    tagAtualTxt: { color: "#6ee7b7", fontSize: 11, fontWeight: "700" },
    btnTema: {
      backgroundColor: "rgba(255,255,255,0.14)",
      borderColor: "rgba(255,255,255,0.22)",
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 9,
    },
    btnTemaTxt: { color: "#fff", fontSize: 12, fontWeight: "700" },
    btnBackupTopo: {
      backgroundColor: "rgba(52,211,153,0.16)",
      borderColor: "rgba(52,211,153,0.35)",
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 9,
    },
    btnBackupTopoTxt: { color: "#6ee7b7", fontSize: 12, fontWeight: "700" },
    heroControles: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 14,
    },
    btnMes: {
      backgroundColor: "rgba(255,255,255,0.14)",
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 9,
    },
    btnMesTxt: { color: "#fff", fontSize: 13, fontWeight: "600" },
    progressoBox: {
      marginTop: 16,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: "rgba(255,255,255,0.12)",
    },
    progressoTopo: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 7,
    },
    progressoTxt: { color: "#cbd5e1", fontSize: 12 },
    progressoPct: { color: "#fff", fontSize: 12, fontWeight: "700" },
    trilha: {
      height: 8,
      borderRadius: 999,
      backgroundColor: "rgba(255,255,255,0.14)",
      overflow: "hidden",
    },
    barra: { height: "100%", backgroundColor: "#34d399", borderRadius: 999 },

    /* KPIs */
    kpiGrid: { gap: 10, marginBottom: 16 },
    kpi: { borderWidth: 1, borderRadius: 14, padding: 16 },
    kpiRotulo: {
      fontSize: 11,
      fontWeight: "700",
      color: k.kpiRotulo,
      letterSpacing: 0.5,
      textTransform: "uppercase",
    },
    kpiValor: { fontSize: 22, fontWeight: "800", marginTop: 4 },
    kpiValorCompacto: { fontSize: 18 },
    kpiLinha: { flexDirection: "row", gap: 10 },

    /* Lista */
    listaTopo: { marginBottom: 12, gap: 10 },
    contadorLinha: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    contador: { fontSize: 16, fontWeight: "700", color: k.texto, flexShrink: 1 },
    btnTodas: { paddingVertical: 4, paddingHorizontal: 2 },
    btnTodasTxt: { fontSize: 12, fontWeight: "700", color: k.segTxtAtivo },
    segmento: {
      flexDirection: "row",
      backgroundColor: k.segFundo,
      padding: 3,
      borderRadius: 9,
      alignSelf: "flex-start",
    },
    segBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7 },
    segBtnAtivo: { backgroundColor: k.segAtivo },
    segTxt: { fontSize: 12, fontWeight: "600", color: k.textoSec },
    segTxtAtivo: { color: k.segTxtAtivo },
    ordemRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    ordemLabel: { fontSize: 12, fontWeight: "600", color: k.muted },
    ordemChip: {
      backgroundColor: k.chipFundo,
      borderColor: k.chipBorda,
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 8,
    },
    ordemChipAtivo: { backgroundColor: "#3b82f6", borderColor: "#3b82f6" },
    ordemChipTxt: { fontSize: 12, fontWeight: "600", color: k.chipTxt },
    vazio: {
      textAlign: "center",
      color: k.muted,
      padding: 32,
      backgroundColor: k.vazioFundo,
      borderRadius: 12,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: k.vazioBorda,
      overflow: "hidden",
    },

    /* Item */
    item: {
      backgroundColor: k.card,
      borderRadius: 12,
      borderLeftWidth: 4,
      marginBottom: 10,
      shadowColor: "#0f172a",
      shadowOpacity: 0.06,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    itemPaga: { opacity: 0.72 },
    itemEditando: { borderWidth: 2, borderColor: "#f59e0b" },
    itemCabeca: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 14,
    },
    itemSub: { flexDirection: "row", alignItems: "center", gap: 8 },
    itemVence: { fontSize: 12, fontWeight: "600", color: k.muted },
    itemDireita: { alignItems: "flex-end", gap: 4 },
    chevron: { fontSize: 10, color: k.muted },
    itemCorpo: { paddingHorizontal: 14, paddingBottom: 14, gap: 12 },
    badgesLinha: { flexDirection: "row", gap: 8 },
    pill: {
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 7,
    },
    pillTxt: { fontSize: 11, fontWeight: "700" },
    itemTitulo: {
      fontSize: 15,
      fontWeight: "700",
      color: k.texto,
      marginBottom: 6,
    },
    riscado: { textDecorationLine: "line-through", color: k.muted },
    badge: {
      alignSelf: "flex-start",
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
    },
    badgeTxt: { fontSize: 11, fontWeight: "700" },
    itemValor: { fontSize: 16, fontWeight: "800", color: k.itemValor },
    itemValorPago: { color: k.itemValorPago },
    datas: {
      flexDirection: "row",
      gap: 8,
      backgroundColor: k.subtle,
      padding: 10,
      borderRadius: 8,
    },
    dataRotulo: {
      fontSize: 10,
      color: k.muted,
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    dataValor: { fontSize: 13, fontWeight: "600", color: k.textoSec },
    acoes: { flexDirection: "row", gap: 8 },
    btnAcao: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 9,
      alignItems: "center",
    },
    btnAcaoTxt: { fontSize: 13, fontWeight: "700" },
    btnEditar: { backgroundColor: k.btnEditarBg },
    btnEditarTxt: { color: k.btnEditarTxt },
    btnPagar: { backgroundColor: k.btnPagarBg },
    btnPagarTxt: { color: k.btnPagarTxt },
    btnReabrir: { backgroundColor: k.btnReabrirBg },
    btnReabrirTxt: { color: k.btnReabrirTxt },
    btnExcluir: { backgroundColor: k.btnExcluirBg },
    btnExcluirTxt: { color: k.btnExcluirTxt },

    /* Abas principais */
    abasBarra: {
      flexDirection: "row",
      backgroundColor: k.segFundo,
      padding: 4,
      borderRadius: 12,
      marginBottom: 14,
    },
    abaBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 9,
      alignItems: "center",
    },
    abaBtnAtivo: { backgroundColor: k.segAtivo },
    abaTxt: { fontSize: 14, fontWeight: "700", color: k.muted },
    abaTxtAtivo: { color: k.segTxtAtivo },

    /* Entradas */
    itemValorEntrada: { color: k.itemValorPago },

    /* Fluxo de caixa */
    fluxoLinha: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: k.card,
      borderRadius: 12,
      padding: 12,
      marginBottom: 8,
    },
    fluxoData: {
      backgroundColor: k.subtle,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 6,
      minWidth: 50,
      alignItems: "center",
    },
    fluxoDataTxt: { fontSize: 12, fontWeight: "800", color: k.textoSec },
    fluxoDesc: { fontSize: 14, fontWeight: "700", color: k.texto },
    fluxoTipo: { fontSize: 11, color: k.muted, marginTop: 2 },
    fluxoValor: { fontSize: 14, fontWeight: "800" },
    fluxoSaida: { color: k.textoSec },
    fluxoSaldo: { fontSize: 11, fontWeight: "600", color: k.muted, marginTop: 2 },
    fluxoSaldoPos: { color: k.itemValorPago },
    fluxoSaldoNeg: { color: k.btnExcluirTxt },
    fluxoResumo: { borderWidth: 1, borderRadius: 12, padding: 12 },
    fluxoResumoOk: {
      backgroundColor: k.kpiPagoBg,
      borderColor: k.kpiPagoBorda,
    },
    fluxoResumoNeg: {
      backgroundColor: k.btnExcluirBg,
      borderColor: "rgba(225,29,72,0.35)",
    },
    fluxoResumoTxt: { fontSize: 13, fontWeight: "700", lineHeight: 19 },
    fluxoNota: { fontSize: 11, lineHeight: 16, color: k.muted },

    /* FAB / Toast */
    fab: {
      position: "absolute",
      right: 16,
      bottom: 24,
      backgroundColor: "#3b82f6",
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderRadius: 999,
      shadowColor: "#3b82f6",
      shadowOpacity: 0.45,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    fabTxt: { color: "#fff", fontSize: 15, fontWeight: "800" },
    toast: {
      position: "absolute",
      left: 16,
      right: 16,
      bottom: 90,
      backgroundColor: "#0f172a",
      borderColor: "rgba(96,165,250,0.45)",
      borderWidth: 1,
      borderRadius: 12,
      padding: 14,
    },
    toastTxt: { color: "#f8fafc", fontSize: 13, lineHeight: 18 },

    /* Formulário */
    modalTela: { flex: 1, backgroundColor: k.modalBg },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: k.modalBorda,
    },
    modalSecao: {
      color: k.modalSecao,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1,
    },
    modalTitulo: {
      color: k.modalTitulo,
      fontSize: 20,
      fontWeight: "800",
      marginTop: 2,
    },
    btnX: {
      width: 36,
      height: 36,
      borderRadius: 9,
      backgroundColor: k.btnXBg,
      alignItems: "center",
      justifyContent: "center",
    },
    btnXTxt: { color: k.btnXTxt, fontSize: 16 },
    label: { color: k.label, fontSize: 13, fontWeight: "600", marginBottom: 6 },
    input: {
      backgroundColor: k.inputBg,
      borderColor: k.inputBorda,
      borderWidth: 1,
      borderRadius: 9,
      paddingHorizontal: 12,
      paddingVertical: 12,
    },
    inputTexto: { color: k.inputTxt, fontSize: 14 },
    inputPlaceholder: { color: k.placeholder, fontSize: 14 },
    btnConcluirData: {
      backgroundColor: "#3b82f6",
      paddingVertical: 9,
      borderRadius: 9,
      alignItems: "center",
      marginTop: 6,
    },
    btnConcluirDataTxt: { color: "#fff", fontWeight: "700" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      backgroundColor: k.chipFundo,
      borderColor: k.chipBorda,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 9,
    },
    chipAtivo: { backgroundColor: "#3b82f6", borderColor: "#60a5fa" },
    chipTxt: { color: k.chipTxt, fontSize: 13, fontWeight: "600" },
    recBox: {
      backgroundColor: k.recBg,
      borderColor: k.recBorda,
      borderWidth: 1,
      borderRadius: 10,
      padding: 14,
    },
    recLinha: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    recTitulo: { color: k.recTitulo, fontSize: 14, fontWeight: "600" },
    dica: {
      color: k.dicaTxt,
      fontSize: 12,
      lineHeight: 18,
      backgroundColor: k.dicaBg,
      padding: 10,
      borderRadius: 7,
    },
    edicaoParcelaBox: {
      backgroundColor: "rgba(245,158,11,0.14)",
      borderColor: "rgba(217,119,6,0.4)",
      borderWidth: 1,
      borderRadius: 10,
      padding: 14,
      gap: 10,
    },
    edicaoParcelaInfo: { color: k.edicaoInfo, fontSize: 13, fontWeight: "600" },
    btnSalvar: {
      backgroundColor: "#3b82f6",
      paddingVertical: 15,
      borderRadius: 10,
      alignItems: "center",
      marginTop: 4,
    },
    btnSalvarTxt: { color: "#fff", fontSize: 15, fontWeight: "800" },
    btnCancelar: {
      backgroundColor: k.cancelarBg,
      borderColor: k.cancelarBorda,
      borderWidth: 1,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center",
    },
    btnCancelarTxt: { color: k.cancelarTxt, fontSize: 14, fontWeight: "600" },

    /* Painel de backup */
    overlay: {
      flex: 1,
      backgroundColor: "rgba(9,13,26,0.78)",
      justifyContent: "center",
      alignItems: "center",
      padding: 18,
    },
    painelBox: {
      backgroundColor: k.painelBg,
      borderColor: k.painelBorda,
      borderWidth: 1,
      borderRadius: 18,
      padding: 22,
      gap: 12,
    },
    painelTag: {
      color: k.painelTag,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 1,
    },
    painelTitulo: { color: k.painelTitulo, fontSize: 19, fontWeight: "800" },
    painelDesc: {
      color: k.painelDescTxt,
      fontSize: 13,
      lineHeight: 19,
      backgroundColor: k.painelDescBg,
      padding: 11,
      borderRadius: 10,
    },
    textarea: {
      height: 150,
      backgroundColor: k.textareaBg,
      color: k.textareaTxt,
      borderColor: k.textareaBorda,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
      fontSize: 12,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    },
    btnPainelVerde: {
      backgroundColor: "#10b981",
      paddingVertical: 13,
      borderRadius: 10,
      alignItems: "center",
    },
    btnPainelVerdeTxt: { color: "#fff", fontWeight: "700", fontSize: 14 },
    btnPainelAzul: {
      backgroundColor: k.painelAzulBg,
      borderColor: k.painelAzulBorda,
      borderWidth: 1,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center",
    },
    btnPainelAzulTxt: { color: k.painelAzulTxt, fontWeight: "700", fontSize: 14 },
    btnPainelTracejado: {
      backgroundColor: k.tracBg,
      borderColor: k.tracBorda,
      borderWidth: 1,
      borderStyle: "dashed",
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center",
    },
    btnPainelTracejadoTxt: { color: k.tracTxt, fontWeight: "700", fontSize: 14 },
    btnPainelCancelar: {
      backgroundColor: k.painelCancBg,
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: "center",
    },
    btnPainelCancelarTxt: { color: k.painelCancTxt, fontSize: 14 },
  });
}
