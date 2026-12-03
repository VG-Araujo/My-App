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

/* ============================ BARRA DE NAVEGAÇÃO (ANDROID) ============================ */

// Mantém a barra do Android (voltar / início / janelas) oculta.
// Deslizar da borda de baixo mostra a barra por alguns segundos e ela some de novo.
// "gatilho" muda quando um modal abre/fecha, porque o Android pode reexibir a barra.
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

function KpiCard({ rotulo, valor, estilo, corValor }) {
  const { st } = useTema();
  return (
    <View style={[st.kpi, estilo]}>
      <Text style={st.kpiRotulo}>{rotulo}</Text>
      <Text style={[st.kpiValor, { color: corValor }]} numberOfLines={1}>
        {valor}
      </Text>
    </View>
  );
}

function ContaItem({ conta, editando, onEditar, onPagar, onExcluir }) {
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
      <View style={st.itemTopo}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <View style={[st.pill, { backgroundColor: cor.bg }]}>
            <Text style={[st.pillTxt, { color: cor.fg }]}>
              {conta.categoria}
            </Text>
          </View>
          <Text style={[st.itemTitulo, conta.paga && st.riscado]}>
            {conta.descricao}
          </Text>
          {conta.tipoRecorrencia === "fixa" && (
            <View style={[st.badge, { backgroundColor: "#e0e7ff" }]}>
              <Text style={[st.badgeTxt, { color: "#3730a3" }]}>↻ Mensal</Text>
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
        <Text style={[st.itemValor, conta.paga && st.itemValorPago]}>
          {formatarMoeda(conta.valor)}
        </Text>
      </View>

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

  const [formAberto, setFormAberto] = useState(false);
  const [edicaoId, setEdicaoId] = useState(null);
  const [f, setF] = useState(formVazio());

  // painel de backup: null | "menu" | "colar" | "importar"
  const [painel, setPainel] = useState(null);
  const [textoCola, setTextoCola] = useState("");
  const [importacao, setImportacao] = useState(null);

  const [aviso, setAviso] = useState("");
  const avisoTimer = useRef(null);

  useBarraNavegacaoOculta(`${formAberto}-${painel}`);

  /* ---------- persistência ---------- */
  useEffect(() => {
    (async () => {
      try {
        const salvo = await AsyncStorage.getItem(STORAGE_KEY);
        if (salvo) setContas(JSON.parse(salvo));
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

  const ehMesAtual = mes === obterMesAtual();

  function alterarMes(delta) {
    const [ano, m] = mes.split("-").map(Number);
    const d = new Date(ano, m - 1 + delta, 1);
    setMes(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }

  /* ---------- formulário ---------- */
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

    /* ----- edição ----- */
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

    /* ----- criação ----- */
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
          setContas((ainel de backup: null | "menu" | "colar" | "importar"
  const [painel, setPainel] = useState(null);
  const [textoCola, setTextoCola] = useState("");
  const [importacao, setImportacao] = useState(null);

  const [aviso, setAviso] = useState("");
  const avisoTimer = useRef(null);

  /* ---------- persistência ---------- */
  useEffect(() => {
    (async () => {
      try {
        const salvo = await AsyncStorage.getItem(STORAGE_KEY);
        if (salvo) setContas(JSON.parse(salvo));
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

  const ehMesAtual = mes === obterMesAtual();

  function alterarMes(delta) {
    const [ano, m] = mes.split("-").map(Number);
    const d = new Date(ano, m - 1 + delta, 1);
    setMes(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }

  /* ---------- formulário ---------- */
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

    /* ----- edição ----- */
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

    /* ----- criação ----- */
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
        versao: 1,
        exportadoEm: new Date().toISOString(),
        criterioOrdenacao: ordem,
        contas,
      },
      null,
      2,
    );
  }

  async function compartilharBackup() {
    if (contas.length === 0) {
      Alert.alert("Sem contas", "Cadastre pelo menos uma conta antes.");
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
    if (contas.length === 0) {
      Alert.alert("Sem contas", "Cadastre pelo menos uma conta antes.");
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
      if (validas.length === 0) {
        Alert.alert("Backup vazio", "Nenhuma conta válida neste backup.");
        setPainel(null);
        return;
      }

      setImportacao({
        lista: validas,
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
    setImportacao(null);
    setPainel(null);
    mostrarAviso(
      adicionadas > 0
        ? `${adicionadas} ${
            adicionadas === 1 ? "nova conta importada" : "novas contas importadas"
          } com sucesso!`
        : "Todas as contas deste backup já estavam cadastradas.",
    );
  }

  function substituirImportacao() {
    if (!importacao) return;
    if (edicaoId) fecharForm();
    setContas([...importacao.lista]);
    mostrarAviso(
      `Backup restaurado! ${importacao.lista.length} ${
        importacao.lista.length === 1 ? "conta carregada" : "contas carregadas"
      }.`,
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
          <TouchableOpacity
            style={st.btnBackupTopo}
            onPress={() => setPainel("menu")}
          >
            <Text style={st.btnBackupTopoTxt}>⇄ Backup</Text>
          </TouchableOpacity>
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
          rotulo="A pagar no mês"
          valor={formatarMoeda(totalPendente)}
          estilo={{ backgroundColor: "#dbeafe", borderColor: "#bfdbfe" }}
          corValor="#1d4ed8"
        />
        <KpiCard
          rotulo="Total pago"
          valor={formatarMoeda(totalPago)}
          estilo={{ backgroundColor: "#d1fae5", borderColor: "#a7f3d0" }}
          corValor="#047857"
        />
        <KpiCard
          rotulo="Total geral do mês"
          valor={formatarMoeda(totalGeral)}
          estilo={{ backgroundColor: "#ede9fe", borderColor: "#ddd6fe" }}
          corValor="#4338ca"
        />
      </View>

      {/* FILTROS / ORDENAÇÃO */}
      <View style={st.listaTopo}>
        <Text style={st.contador}>
          {contasDoMes.length} {contasDoMes.length === 1 ? "conta" : "contas"}{" "}
          neste mês
        </Text>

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
    </View>
  );

  const textoVazio =
    contasDoMes.length > 0 && filtro !== "todas"
      ? filtro === "pendentes"
        ? "Parabéns! Nenhuma conta pendente neste mês."
        : "Nenhuma conta marcada como paga neste mês ainda."
      : "Nenhuma conta cadastrada para este mês.";

  return (
    <SafeAreaView style={st.tela} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor="#e6ecf5" />

      <FlatList
        data={exibidas}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={cabecalho}
        ListEmptyComponent={<Text style={st.vazio}>{textoVazio}</Text>}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        renderItem={({ item }) => (
          <ContaItem
            conta={item}
            editando={item.id === edicaoId}
            onEditar={() => iniciarEdicao(item)}
            onPagar={() => alternarStatus(item.id)}
            onExcluir={() => excluirConta(item)}
          />
        )}
      />

      <TouchableOpacity style={st.fab} onPress={abrirNovo} activeOpacity={0.85}>
        <Text style={st.fabTxt}>+ Nova conta</Text>
      </TouchableOpacity>

      {!!aviso && (
        <View style={st.toast} pointerEvents="none">
          <Text style={st.toastTxt}>{aviso}</Text>
        </View>
      )}

      {/* ================= MODAL DO FORMULÁRIO ================= */}
      <Modal
        visible={formAberto}
        animationType="slide"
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
                  style={[st.modalSecao, edicaoId && { color: "#fbbf24" }]}
                >
                  {edicaoId ? "EDITANDO CONTA" : "CADASTRAR CONTA"}
                </Text>
                <Text style={st.modalTitulo}>Minhas contas</Text>
              </View>
              <TouchableOpacity style={st.btnX} onPress={fecharForm}>
                <Text style={{ color: "#f8fafc", fontSize: 16 }}>✕</Text>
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
                  placeholderTextColor="#64748b"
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
                  placeholderTextColor="#64748b"
                  keyboardType="decimal-pad"
                />
              </View>

              {/* Recorrência (não aparece ao editar uma parcela) */}
              {!edicaoParcelada && (
                <View style={st.recBox}>
                  <View style={st.recLinha}>
                    <Text style={st.recTitulo}>Conta recorrente</Text>
                    <Switch
                      value={f.recorrente}
                      onValueChange={(v) => setCampo("recorrente", v)}
                      trackColor={{ true: "#3b82f6", false: "#475569" }}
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
                      trackColor={{ true: "#f59e0b", false: "#475569" }}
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

      {/* ================= MODAL DE BACKUP ================= */}
      <Modal
        visible={painel !== null}
        transparent
        animationType="fade"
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
                    placeholderTextColor="#64748b"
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
                  <Text style={st.painelTitulo}>Backup carregado com sucesso</Text>
                  <Text style={st.painelDesc}>
                    Encontramos {importacao.lista.length}{" "}
                    {importacao.lista.length === 1
                      ? "conta válida"
                      : "contas válidas"}{" "}
                    no backup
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
      <MinhasContas />
    </SafeAreaProvider>
  );
}

/* ============================ ESTILOS ============================ */

const st = StyleSheet.create({
  tela: { flex: 1, backgroundColor: "#e6ecf5" },

  /* Hero */
  hero: {
    backgroundColor: "#1e1b4b",
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
  },
  heroTopo: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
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
  btnBackupTopo: {
    backgroundColor: "rgba(52,211,153,0.16)",
    borderColor: "rgba(52,211,153,0.35)",
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
  },
  btnBackupTopoTxt: { color: "#6ee7b7", fontSize: 12, fontWeight: "700" },
  heroControles: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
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
    color: "#334155",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  kpiValor: { fontSize: 22, fontWeight: "800", marginTop: 4 },

  /* Lista */
  listaTopo: { marginBottom: 12, gap: 10 },
  contador: { fontSize: 16, fontWeight: "700", color: "#0f172a" },
  segmento: {
    flexDirection: "row",
    backgroundColor: "#e2e8f0",
    padding: 3,
    borderRadius: 9,
    alignSelf: "flex-start",
  },
  segBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7 },
  segBtnAtivo: { backgroundColor: "#fff" },
  segTxt: { fontSize: 12, fontWeight: "600", color: "#334155" },
  segTxtAtivo: { color: "#2563eb" },
  ordemRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ordemLabel: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  ordemChip: {
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  ordemChipAtivo: { backgroundColor: "#3b82f6", borderColor: "#3b82f6" },
  ordemChipTxt: { fontSize: 12, fontWeight: "600", color: "#0f172a" },
  vazio: {
    textAlign: "center",
    color: "#64748b",
    padding: 32,
    backgroundColor: "rgba(241,245,249,0.7)",
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#cbd5e1",
    overflow: "hidden",
  },

  /* Item */
  item: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderLeftWidth: 4,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    shadowColor: "#0f172a",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  itemPaga: { opacity: 0.72 },
  itemEditando: { borderWidth: 2, borderColor: "#f59e0b" },
  itemTopo: { flexDirection: "row", justifyContent: "space-between" },
  pill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
  },
  pillTxt: { fontSize: 12, fontWeight: "700" },
  itemTitulo: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
    marginTop: 6,
    marginBottom: 4,
  },
  riscado: { textDecorationLine: "line-through", color: "#64748b" },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeTxt: { fontSize: 11, fontWeight: "700" },
  itemValor: { fontSize: 16, fontWeight: "800", color: "#2563eb" },
  datas: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#f1f5f9",
    padding: 10,
    borderRadius: 8,
  },
  dataRotulo: {
    fontSize: 10,
    color: "#64748b",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  dataValor: { fontSize: 13, fontWeight: "600", color: "#334155" },
  acoes: { flexDirection: "row", gap: 8 },
  btnAcao: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: "center",
  },
  btnAcaoTxt: { fontSize: 13, fontWeight: "700" },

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

  /* Formulário (tema escuro) */
  modalTela: { flex: 1, backgroundColor: "#0f172a" },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(148,163,184,0.16)",
  },
  modalSecao: {
    color: "#60a5fa",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  modalTitulo: { color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 2 },
  btnX: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: "#1e293b",
    alignItems: "center",
    justifyContent: "center",
  },
  label: { color: "#cbd5e1", fontSize: 13, fontWeight: "600", marginBottom: 6 },
  input: {
    backgroundColor: "#1e293b",
    borderColor: "rgba(148,163,184,0.22)",
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  inputTexto: { color: "#f8fafc", fontSize: 14 },
  inputPlaceholder: { color: "#64748b", fontSize: 14 },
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
    backgroundColor: "#1e293b",
    borderColor: "rgba(148,163,184,0.22)",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  chipAtivo: { backgroundColor: "#3b82f6", borderColor: "#60a5fa" },
  chipTxt: { color: "#cbd5e1", fontSize: 13, fontWeight: "600" },
  recBox: {
    backgroundColor: "rgba(30,41,59,0.8)",
    borderColor: "rgba(148,163,184,0.16)",
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
  },
  recLinha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  recTitulo: { color: "#f1f5f9", fontSize: 14, fontWeight: "600" },
  dica: {
    color: "#94a3b8",
    fontSize: 12,
    lineHeight: 18,
    backgroundColor: "rgba(15,23,42,0.5)",
    padding: 10,
    borderRadius: 7,
  },
  edicaoParcelaBox: {
    backgroundColor: "rgba(217,119,6,0.14)",
    borderColor: "rgba(251,191,36,0.35)",
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    gap: 10,
  },
  edicaoParcelaInfo: { color: "#fde68a", fontSize: 13, fontWeight: "600" },
  btnSalvar: {
    backgroundColor: "#3b82f6",
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  btnSalvarTxt: { color: "#fff", fontSize: 15, fontWeight: "800" },
  btnCancelar: {
    backgroundColor: "rgba(148,163,184,0.14)",
    borderColor: "rgba(148,163,184,0.25)",
    borderWidth: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  btnCancelarTxt: { color: "#e2e8f0", fontSize: 14, fontWeight: "600" },

  /* Painel de backup */
  overlay: {
    flex: 1,
    backgroundColor: "rgba(9,13,26,0.78)",
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  painelBox: {
    backgroundColor: "#172038",
    borderColor: "rgba(52,211,153,0.4)",
    borderWidth: 1,
    borderRadius: 18,
    padding: 22,
    gap: 12,
  },
  painelTag: {
    color: "#34d399",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
  },
  painelTitulo: { color: "#fff", fontSize: 19, fontWeight: "800" },
  painelDesc: {
    color: "#cbd5e1",
    fontSize: 13,
    lineHeight: 19,
    backgroundColor: "rgba(15,23,42,0.6)",
    padding: 11,
    borderRadius: 10,
  },
  textarea: {
    height: 150,
    backgroundColor: "#1e293b",
    color: "#e2e8f0",
    borderColor: "rgba(148,163,184,0.3)",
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
    backgroundColor: "rgba(59,130,246,0.18)",
    borderColor: "rgba(96,165,250,0.35)",
    borderWidth: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  btnPainelAzulTxt: { color: "#93c5fd", fontWeight: "700", fontSize: 14 },
  btnPainelTracejado: {
    backgroundColor: "rgba(148,163,184,0.12)",
    borderColor: "rgba(148,163,184,0.35)",
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  btnPainelTracejadoTxt: { color: "#e2e8f0", fontWeight: "700", fontSize: 14 },
  btnPainelCancelar: {
    backgroundColor: "rgba(148,163,184,0.12)",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  btnPainelCancelarTxt: { color: "#94a3b8", fontSize: 14 },
});
