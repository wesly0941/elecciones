// Configuración de Supabase
const SUPABASE_URL = 'https://evwxzbnsotdaxjifwxnh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Psw8EiuUJuEkEzwK9P2l1g_m8xZyoPB';
const TABLA_NOMINA = 'nomina_votos';

const supabaseClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

let nomina = [];
let trabajadorSeleccionado = null;

document.addEventListener('DOMContentLoaded', async () => {
  await cargarNominaDesdeSupabase();
});

function setCargando(mensaje) {
  const tbodyUltimos = document.getElementById('tabla-ultimos-votos');
  const tbodyNomina = document.getElementById('tabla-nomina');
  if (tbodyUltimos) {
    tbodyUltimos.innerHTML = `<tr><td colspan="5" class="p-4 text-center text-slate-500">${mensaje}</td></tr>`;
  }
  if (tbodyNomina) {
    tbodyNomina.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-500">${mensaje}</td></tr>`;
  }
}

function normalizarFilaDB(row) {
  return {
    nacionalidad: row.nacionalidad || 'V',
    cedula: String(row.cedula || '').trim(),
    nombre: row.nombre || 'SIN NOMBRE',
    ambito: row.ambito || 'CPC',
    direccion: row.direccion || 'CPC GENERAL',
    estado: row.estado || 'Distrito Capital',
    cargo: row.cargo || 'N/A',
    voto: Boolean(row.voto),
    hora: row.hora || null
  };
}

async function cargarNominaDesdeSupabase() {
  if (!supabaseClient) {
    alert('No se cargó el SDK de Supabase. Verifica la etiqueta <script> en tu HTML.');
    return;
  }

  setCargando('Cargando nómina completa desde Supabase...');

  const tamanoPagina = 1000;
  let desde = 0;
  let todosLosDatos = [];

  while (true) {
    const { data, error } = await supabaseClient
      .from(TABLA_NOMINA)
      .select('*')
      .order('cedula', { ascending: true })
      .range(desde, desde + tamanoPagina - 1);

    if (error) {
      console.error('Error al leer de Supabase:', error);
      alert('Error al cargar los datos desde Supabase: ' + error.message);
      actualizarTablas();
      return;
    }

    if (!data || data.length === 0) {
      break;
    }

    todosLosDatos = todosLosDatos.concat(data);

    if (data.length < tamanoPagina) {
      break;
    }

    desde += tamanoPagina;
  }

  // Ordenar alfabéticamente en memoria para evitar cortes por paginación
  todosLosDatos.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

  nomina = todosLosDatos.map(normalizarFilaDB);
  actualizarTablas();
  actualizarDashboard();
}

function cambiarPestana(pestana) {
  document.getElementById('sec-registro').classList.add('hidden');
  document.getElementById('sec-dashboard').classList.add('hidden');
  document.getElementById('sec-nomina').classList.add('hidden');

  document.getElementById('tab-registro').classList.remove('active');
  document.getElementById('tab-dashboard').classList.remove('active');
  document.getElementById('tab-nomina').classList.remove('active');

  document.getElementById('sec-' + pestana).classList.remove('hidden');
  document.getElementById('tab-' + pestana).classList.add('active');

  if (pestana === 'dashboard') {
    actualizarDashboard();
  }
}

function buscarCedula() {
  let cedulaBusqueda = document.getElementById('input-cedula').value.trim().toUpperCase();
  cedulaBusqueda = cedulaBusqueda.replace(/^V-|^E-|^V|^E/, '').replace(/\./g, '').trim();

  const infoBox = document.getElementById('info-trabajador');
  const statusVoto = document.getElementById('status-voto');
  const btnVotar = document.getElementById('btn-votar');

  if (!cedulaBusqueda) {
    alert("Por favor ingrese una cédula.");
    return;
  }

  const enBase = nomina.find(p => p.cedula.toString().trim() === cedulaBusqueda);

  if (!enBase) {
    alert("Cédula " + cedulaBusqueda + " no encontrada en la nómina.");
    infoBox.classList.add('hidden');
    trabajadorSeleccionado = null;
    return;
  }

  trabajadorSeleccionado = enBase;
  document.getElementById('lbl-nombre').innerText = enBase.nombre;
  document.getElementById('lbl-cedula').innerText = (enBase.nacionalidad || 'V') + '-' + enBase.cedula;
  document.getElementById('lbl-ambito').innerText = enBase.ambito === 'CPC' ? 'CPC Caracas (Dirección)' : 'Sede Estadal';
  document.getElementById('lbl-direccion').innerText = enBase.direccion;
  document.getElementById('lbl-estado').innerText = enBase.estado;

  infoBox.classList.remove('hidden');

  if (enBase.voto) {
    statusVoto.innerText = "YA EJERCIÓ SU VOTO (" + (enBase.hora || '') + ")";
    statusVoto.className = "mt-2 text-center py-1 rounded text-xs font-bold bg-rose-100 text-rose-700 border border-rose-300";
    btnVotar.classList.add('hidden');
  } else {
    statusVoto.innerText = "PENDIENTE POR VOTAR";
    statusVoto.className = "mt-2 text-center py-1 rounded text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300";
    btnVotar.classList.remove('hidden');
  }
}

async function confirmarVoto() {
  if (!trabajadorSeleccionado || !supabaseClient) return;

  const ahora = new Date();
  const horaFormateada = ahora.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const { error } = await supabaseClient
    .from(TABLA_NOMINA)
    .update({
      voto: true,
      hora: horaFormateada,
      updated_at: new Date().toISOString()
    })
    .eq('cedula', trabajadorSeleccionado.cedula);

  if (error) {
    console.error('Error al confirmar voto:', error);
    alert('No se pudo guardar el voto en Supabase: ' + error.message);
    return;
  }

  trabajadorSeleccionado.voto = true;
  trabajadorSeleccionado.hora = horaFormateada;

  actualizarTablas();
  actualizarDashboard();
  buscarCedula();
}

function actualizarTablas() {
  // 1. Tabla de Votos Recientes
  const tbodyUltimos = document.getElementById('tabla-ultimos-votos');
  tbodyUltimos.innerHTML = '';
  const votaron = nomina.filter(p => p.voto);

  if (votaron.length === 0) {
    tbodyUltimos.innerHTML = '<tr><td colspan="5" class="p-4 text-center text-slate-400">Sin votos registrados aún.</td></tr>';
  } else {
    [...votaron].reverse().slice(0, 8).forEach(p => {
      const tr = document.createElement('tr');
      tr.className = 'border-b hover:bg-slate-50';
      tr.innerHTML =
        '<td class="p-3 font-mono font-bold text-slate-700">' + (p.nacionalidad || 'V') + '-' + p.cedula + '</td>' +
        '<td class="p-3 font-semibold">' + p.nombre + '</td>' +
        '<td class="p-3"><span class="px-2 py-0.5 rounded text-xs font-bold ' + (p.ambito === 'CPC' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800') + '">' + p.ambito + '</span></td>' +
        '<td class="p-3">' + (p.ambito === 'CPC' ? p.direccion : p.estado) + '</td>' +
        '<td class="p-3 text-emerald-600 font-bold">' + (p.hora || '-') + '</td>';
      tbodyUltimos.appendChild(tr);
    });
  }

  // 2. Tabla de Nómina Completa
  const tbodyNomina = document.getElementById('tabla-nomina');
  tbodyNomina.innerHTML = '';

  if (nomina.length === 0) {
    tbodyNomina.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-slate-400">No hay trabajadores en el sistema. Use el botón "Cargar Nómina Excel" para importar su archivo.</td></tr>';
    return;
  }

  const fragment = document.createDocumentFragment();
  nomina.forEach(p => {
    const tr = document.createElement('tr');
    tr.className = 'border-b hover:bg-slate-50';
    const estadoVoto = p.voto
      ? '<span class="px-2 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800">Votó (' + (p.hora || '') + ')</span>'
      : '<span class="px-2 py-1 rounded text-xs font-bold bg-slate-100 text-slate-600">No Votó</span>';

    tr.innerHTML =
      '<td class="p-3 font-mono font-bold text-slate-800">' + (p.nacionalidad || 'V') + '-' + p.cedula + '</td>' +
      '<td class="p-3 font-medium">' + p.nombre + '</td>' +
      '<td class="p-3 font-bold text-xs"><span class="px-2 py-0.5 rounded ' + (p.ambito === 'CPC' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800') + '">' + p.ambito + '</span></td>' +
      '<td class="p-3">' + p.direccion + '</td>' +
      '<td class="p-3 font-semibold">' + p.estado + '</td>' +
      '<td class="p-3">' + estadoVoto + '</td>';
    fragment.appendChild(tr);
  });
  tbodyNomina.appendChild(fragment);
}

function actualizarDashboard() {
  const total = nomina.length;
  const votos = nomina.filter(p => p.voto).length;
  const noVotaron = total - votos;
  const porcentajeTotal = total > 0 ? ((votos / total) * 100).toFixed(1) : 0;

  document.getElementById('kpi-total').innerText = total;
  document.getElementById('kpi-votos').innerText = votos;
  document.getElementById('kpi-faltantes').innerText = noVotaron;
  document.getElementById('kpi-porcentaje').innerText = porcentajeTotal + '%';

  // 1. CONSOLIDADO DIRECCIONES (CPC CARACAS)
  const dirMap = {};
  nomina.filter(p => p.ambito === 'CPC').forEach(p => {
    if (!dirMap[p.direccion]) dirMap[p.direccion] = { nomina: 0, votaron: 0, noVotaron: 0 };
    dirMap[p.direccion].nomina++;
    if (p.voto) dirMap[p.direccion].votaron++;
    else dirMap[p.direccion].noVotaron++;
  });

  const listDirecciones = Object.keys(dirMap).map(dir => {
    const nom = dirMap[dir].nomina;
    const vot = dirMap[dir].votaron;
    const pct = nom > 0 ? (vot / nom) * 100 : 0;
    return {
      nombre: dir,
      nomina: nom,
      votaron: vot,
      noVotaron: dirMap[dir].noVotaron,
      porcentaje: pct
    };
  }).sort((a, b) => b.porcentaje - a.porcentaje || b.votaron - a.votaron);

  const tbodyDirecciones = document.getElementById('tabla-consolidado-direcciones');
  tbodyDirecciones.innerHTML = '';
  let totNomDir = 0, totVotDir = 0, totNoVotDir = 0;

  listDirecciones.forEach(item => {
    totNomDir += item.nomina;
    totVotDir += item.votaron;
    totNoVotDir += item.noVotaron;
    const pctTxt = item.porcentaje.toFixed(1);

    tbodyDirecciones.innerHTML += `
      <tr class="border-b hover:bg-slate-50 transition-all">
        <td class="p-2 text-left font-medium border-r">${item.nombre}</td>
        <td class="p-2 border-r">${item.nomina}</td>
        <td class="p-2 border-r font-bold text-emerald-600">${item.votaron}</td>
        <td class="p-2 border-r font-bold text-rose-600">${item.noVotaron}</td>
        <td class="p-2 text-left">
          <div class="flex items-center gap-2">
            <span class="font-bold w-12 text-right">${pctTxt}%</span>
            <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
              <div class="bg-emerald-500 h-2 rounded-full" style="width: ${pctTxt}%"></div>
            </div>
          </div>
        </td>
      </tr>
    `;
  });

  const pctTotalDir = totNomDir > 0 ? ((totVotDir / totNomDir) * 100).toFixed(1) : 0;
  tbodyDirecciones.innerHTML += `
    <tr class="bg-red-800 text-white font-extrabold text-xs">
      <td class="p-2.5 text-left border-r">TOTAL DIRECCIONES</td>
      <td class="p-2.5 border-r">${totNomDir}</td>
      <td class="p-2.5 border-r">${totVotDir}</td>
      <td class="p-2.5 border-r">${totNoVotDir}</td>
      <td class="p-2.5 text-left font-bold">${pctTotalDir}%</td>
    </tr>
  `;

  // 2. CONSOLIDADO ESTADOS DE VENEZUELA
  const estMap = {};
  nomina.filter(p => p.ambito === 'ESTADOS').forEach(p => {
    if (!estMap[p.estado]) estMap[p.estado] = { nomina: 0, votaron: 0, noVotaron: 0 };
    estMap[p.estado].nomina++;
    if (p.voto) estMap[p.estado].votaron++;
    else estMap[p.estado].noVotaron++;
  });

  const listEstados = Object.keys(estMap).map(est => {
    const nom = estMap[est].nomina;
    const vot = estMap[est].votaron;
    const pct = nom > 0 ? (vot / nom) * 100 : 0;
    return {
      nombre: est,
      nomina: nom,
      votaron: vot,
      noVotaron: estMap[est].noVotaron,
      porcentaje: pct
    };
  }).sort((a, b) => b.porcentaje - a.porcentaje || b.votaron - a.votaron);

  const tbodyEstados = document.getElementById('tabla-consolidado-estados');
  tbodyEstados.innerHTML = '';
  let totNomEst = 0, totVotEst = 0, totNoVotEst = 0;

  listEstados.forEach(item => {
    totNomEst += item.nomina;
    totVotEst += item.votaron;
    totNoVotEst += item.noVotaron;
    const pctTxt = item.porcentaje.toFixed(1);

    tbodyEstados.innerHTML += `
      <tr class="border-b hover:bg-slate-50 transition-all">
        <td class="p-2 text-left font-medium border-r">${item.nombre}</td>
        <td class="p-2 border-r">${item.nomina}</td>
        <td class="p-2 border-r font-bold text-emerald-600">${item.votaron}</td>
        <td class="p-2 border-r font-bold text-rose-600">${item.noVotaron}</td>
        <td class="p-2 text-left">
          <div class="flex items-center gap-2">
            <span class="font-bold w-12 text-right">${pctTxt}%</span>
            <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
              <div class="bg-emerald-500 h-2 rounded-full" style="width: ${pctTxt}%"></div>
            </div>
          </div>
        </td>
      </tr>
    `;
  });

  const pctTotalEst = totNomEst > 0 ? ((totVotEst / totNomEst) * 100).toFixed(1) : 0;
  tbodyEstados.innerHTML += `
    <tr class="bg-red-800 text-white font-extrabold text-xs">
      <td class="p-2.5 text-left border-r">TOTAL ESTADOS</td>
      <td class="p-2.5 border-r">${totNomEst}</td>
      <td class="p-2.5 border-r">${totVotEst}</td>
      <td class="p-2.5 border-r">${totNoVotEst}</td>
      <td class="p-2.5 text-left font-bold">${pctTotalEst}%</td>
    </tr>
  `;
}

// LECTURA PRECISA DE ARCHIVO EXCEL + UPSERT EN SUPABASE
function cargarArchivoExcel(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function(evt) {
    const data = new Uint8Array(evt.target.result);
    const workbook = XLSX.read(data, { type: 'array' });
    const firstSheet = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheet];

    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });

    if (matrix.length === 0) {
      alert("El archivo Excel está vacío.");
      return;
    }

    let headerRowIdx = -1;
    for (let r = 0; r < Math.min(15, matrix.length); r++) {
      const row = matrix[r].map(c => c.toString().toUpperCase().trim());
      if (row.includes("CÉDULA") || row.includes("CEDULA") || row.includes("APELLIDOS Y NOMBRES")) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      alert("No se encontró la fila de encabezados ('Cédula', 'Apellidos y Nombres').");
      return;
    }

    const jsonRows = XLSX.utils.sheet_to_json(sheet, { range: headerRowIdx, defval: "" });

    const mapaRegistros = new Map();

    jsonRows.forEach(row => {
      const keyCedula = Object.keys(row).find(k => k.trim().toUpperCase().includes("CEDULA") || k.trim().toUpperCase().includes("CÉDULA"));
      const keyNombre = Object.keys(row).find(k => k.trim().toUpperCase().includes("APELLIDOS") || k.trim().toUpperCase().includes("NOMBRE"));
      const keyDireccion = Object.keys(row).find(k => k.trim().toUpperCase().includes("UNIDAD") || k.trim().toUpperCase().includes("DIRECCION") || k.trim().toUpperCase().includes("DIRECCIÓN"));
      const keyEstado = Object.keys(row).find(k => k.trim().toUpperCase() === "ESTADO" || k.trim().toUpperCase() === "ENTIDAD");
      const keyNac = Object.keys(row).find(k => k.trim().toUpperCase().includes("NACIONALIDAD"));
      const keyCargo = Object.keys(row).find(k => k.trim().toUpperCase().includes("CARGO"));

      const valCedula = keyCedula
        ? row[keyCedula].toString().trim().replace(/^V-|^E-|^V|^E/i, '').replace(/\./g, '').trim()
        : "";
      if (!valCedula || isNaN(valCedula)) return;

      const valNombre = keyNombre ? row[keyNombre].toString().trim() : "SIN NOMBRE";
      const valDireccion = keyDireccion ? row[keyDireccion].toString().trim() : "CPC GENERAL";
      const valEstado = keyEstado ? row[keyEstado].toString().trim() : "Distrito Capital";
      const valNac = keyNac ? row[keyNac].toString().trim() : "V";
      const valCargo = keyCargo ? row[keyCargo].toString().trim() : "N/A";
      const esEstado = valEstado.toUpperCase() !== "DISTRITO CAPITAL" && valEstado.toUpperCase() !== "CPC";

      const previo = nomina.find(p => p.cedula === valCedula);

      mapaRegistros.set(valCedula, {
        nacionalidad: valNac || "V",
        cedula: valCedula,
        nombre: valNombre,
        ambito: esEstado ? "ESTADOS" : "CPC",
        direccion: valDireccion,
        estado: valEstado,
        cargo: valCargo,
        voto: previo ? previo.voto : false,
        hora: previo ? previo.hora : null,
        updated_at: new Date().toISOString()
      });
    });

    const registrosAEnviar = Array.from(mapaRegistros.values());

    if (registrosAEnviar.length === 0) {
      alert("No se cargaron cédulas numéricas válidas.");
      return;
    }

    const tamanoLote = 500;
    for (let i = 0; i < registrosAEnviar.length; i += tamanoLote) {
      const lote = registrosAEnviar.slice(i, i + tamanoLote);
      const { error } = await supabaseClient
        .from(TABLA_NOMINA)
        .upsert(lote, { onConflict: 'cedula' });

      if (error) {
        console.error('Error al subir lote a Supabase:', error);
        alert('Error al guardar en Supabase: ' + error.message);
        return;
      }
    }

    await cargarNominaDesdeSupabase();
    alert(`¡Éxito! Se sincronizaron ${registrosAEnviar.length} trabajadores en Supabase.`);
    e.target.value = '';
  };
  reader.readAsArrayBuffer(file);
}

// DESCARGAR PLANTILLA MODELO EXCEL
function descargarPlantillaExcel() {
  const modelo = [
    { NACIONALIDAD: "V", CEDULA: "12345678", "APELLIDOS Y NOMBRES": "PÉREZ JUAN", AMBITO: "CPC", "UNIDAD ADSCRIPCIÓN": "DIRECCION DE GESTION HUMANA", ESTADO: "Distrito Capital", CARGO: "ANALISTA" },
    { NACIONALIDAD: "V", CEDULA: "87654321", "APELLIDOS Y NOMBRES": "MUJICA LOPEZ, JOSE EVARISTO", AMBITO: "ESTADOS", "UNIDAD ADSCRIPCIÓN": "DIRECCION CENTRO NACIONAL DE CONTROL (ENTIDAD ESTADO YARACUY)", ESTADO: "Yaracuy", CARGO: "JEFE DE DIVISION" }
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(modelo);
  XLSX.utils.book_append_sheet(wb, ws, "PLANTILLA_NOMINA");
  XLSX.writeFile(wb, "Modelo_Carga_Nomina_IPOSTEL.xlsx");
}

// EXPORTAR CONSOLIDADO Y DETALLE A EXCEL
function exportarExcel() {
  if (nomina.length === 0) {
    alert("No hay datos cargados para exportar.");
    return;
  }

  const dirMap = {};
  nomina.filter(p => p.ambito === 'CPC').forEach(p => {
    if (!dirMap[p.direccion]) dirMap[p.direccion] = { NOMINA: 0, VOTARON: 0, "NO VOTARON": 0 };
    dirMap[p.direccion].NOMINA++;
    if (p.voto) dirMap[p.direccion].VOTARON++;
    else dirMap[p.direccion]["NO VOTARON"]++;
  });

  const dataDirecciones = Object.keys(dirMap).map(dir => {
    const nom = dirMap[dir].NOMINA;
    const vot = dirMap[dir].VOTARON;
    const pct = nom > 0 ? (vot / nom) * 100 : 0;
    return {
      "DIRECCIÓN (CPC CARACAS)": dir,
      "NÓMINA": nom,
      "VOTARON": vot,
      "NO VOTARON": dirMap[dir]["NO VOTARON"],
      "% CUMPLIMIENTO": pct.toFixed(1) + "%",
      _pct: pct
    };
  }).sort((a, b) => b._pct - a._pct).map(({ _pct, ...rest }) => rest);

  const estMap = {};
  nomina.filter(p => p.ambito === 'ESTADOS').forEach(p => {
    if (!estMap[p.estado]) estMap[p.estado] = { NOMINA: 0, VOTARON: 0, "NO VOTARON": 0 };
    estMap[p.estado].NOMINA++;
    if (p.voto) estMap[p.estado].VOTARON++;
    else estMap[p.estado]["NO VOTARON"]++;
  });

  const dataEstados = Object.keys(estMap).map(est => {
    const nom = estMap[est].NOMINA;
    const vot = estMap[est].VOTARON;
    const pct = nom > 0 ? (vot / nom) * 100 : 0;
    return {
      "ESTADO": est,
      "NÓMINA": nom,
      "VOTARON": vot,
      "NO VOTARON": estMap[est]["NO VOTARON"],
      "% CUMPLIMIENTO": pct.toFixed(1) + "%",
      _pct: pct
    };
  }).sort((a, b) => b._pct - a._pct).map(({ _pct, ...rest }) => rest);

  const dataDetalle = nomina.map(p => ({
    "NACIONALIDAD": p.nacionalidad || "V",
    "CÉDULA": p.cedula,
    "APELLIDOS Y NOMBRES": p.nombre,
    "ÁMBITO": p.ambito,
    "DIRECCIÓN / UNIDAD": p.direccion,
    "ESTADO": p.estado,
    "CARGO": p.cargo || "N/A",
    "ESTATUS VOTO": p.voto ? "VOTÓ" : "NO VOTÓ",
    "HORA REGISTRO": p.hora || "-"
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataDirecciones), "CONSOLIDADO DIRECCIONES CPC");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataEstados), "CONSOLIDADO ESTADOS");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataDetalle), "DETALLE TRABAJADORES");

  const hoy = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `Reporte_Control_Votos_IPOSTEL_${hoy}.xlsx`);
}

async function limpiarDatos() {
  if (!supabaseClient) return;
  if (confirm("¿Desea reiniciar todos los datos de la nómina y votos en Supabase?")) {
    const { error } = await supabaseClient
      .from(TABLA_NOMINA)
      .delete()
      .neq('cedula', '');

    if (error) {
      console.error('Error al limpiar datos:', error);
      alert('No se pudieron borrar los registros en Supabase: ' + error.message);
      return;
    }

    nomina = [];
    trabajadorSeleccionado = null;
    document.getElementById('info-trabajador')?.classList.add('hidden');
    actualizarTablas();
    actualizarDashboard();
  }
}