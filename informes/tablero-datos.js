/*
 * Tablero de Gana: lectura de la hoja pública de datos agregados (pestañas TB_*).
 *
 * La hoja la llena cada día el Apps Script de Gana (media-bridge, apps_script/gana/Tablero.js) y
 * solo trae cifras agregadas. Aquí se leen sus pestañas como CSV y se arma el objeto de datos
 * que dibuja tablero.html. Si la hoja no está configurada o no responde, el tablero usa la copia
 * fija que lleva dentro.
 */
(function (raiz) {
  'use strict';

  const PESTANAS = ['TB_INFO', 'TB_PAUTA_MES', 'TB_PAUTA_DIA', 'TB_PAUTA_CAMPANA', 'TB_VENTAS_MES', 'TB_VENTAS_DIA_APP',
    'TB_VENTAS_PRODUCTO', 'TB_CLIENTES_LINEA', 'TB_CLIENTES_TRAMOS', 'TB_CLIENTES_MES', 'TB_PERFIL'];

  /** CSV a filas (comillas dobles y saltos de línea dentro de comillas). */
  function parseCSV(texto) {
    const filas = [];
    let fila = [];
    let celda = '';
    let comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (comillas) {
        if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
        else if (c === '"') comillas = false;
        else celda += c;
      } else if (c === '"') comillas = true;
      else if (c === ',') { fila.push(celda); celda = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        fila.push(celda); filas.push(fila); fila = []; celda = '';
      } else celda += c;
    }
    if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
    return filas.filter(function (f) { return f.some(function (x) { return x !== ''; }); });
  }

  const num = function (x) { const n = Number(x); return isFinite(n) ? n : 0; };

  /** Pestañas TB_* (filas sin encabezado, todo texto) al objeto de datos del tablero. */
  function armarDatos(t) {
    const info = {};
    t.TB_INFO.forEach(function (r) { info[r[0]] = r[1]; });
    const D = {
      pauta_mes: {}, pres_mes: {}, pauta_dia: {}, ventas_dia_app: {}, concentracion: {}, activos30: {},
      recencia: [], frecuencia: [], segmentos: [], primera_compra_mes: [], altas_mes: [], genero: {}, edad: {}, origen: {},
    };
    t.TB_PAUTA_MES.forEach(function (r) {
      D.pauta_mes[r[0]] = { inv: num(r[1]), clics: num(r[2]), inter: num(r[3]) };
      D.pres_mes[r[0]] = num(r[4]);
    });
    t.TB_PAUTA_DIA.forEach(function (r) { D.pauta_dia[r[0]] = num(r[1]); });
    D.pauta_camp = t.TB_PAUTA_CAMPANA.map(function (r) {
      return [r[0], r[1], r[2], r[3], num(r[4]), num(r[5]), num(r[6]), num(r[7]), num(r[8]), num(r[9])];
    });
    D.ventas_mes = t.TB_VENTAS_MES.map(function (r) { return [r[0], r[1], num(r[2]), num(r[3])]; });
    t.TB_VENTAS_DIA_APP.forEach(function (r) { D.ventas_dia_app[r[0]] = [num(r[1]), num(r[2])]; });
    D.ventas_prod = t.TB_VENTAS_PRODUCTO.map(function (r) { return [r[0], r[1], r[2], num(r[3])]; });
    t.TB_CLIENTES_LINEA.forEach(function (r) {
      D.concentracion[r[0]] = { clientes: num(r[1]), valor: num(r[2]), top10_pct: num(r[3]) };
      D.activos30[r[0]] = num(r[4]);
    });
    t.TB_CLIENTES_TRAMOS.forEach(function (r) {
      const lista = { recencia: D.recencia, frecuencia: D.frecuencia, segmento: D.segmentos }[r[1]];
      if (lista) lista.push([r[0], r[2], num(r[3])]);
    });
    t.TB_CLIENTES_MES.forEach(function (r) {
      if (r[0] === 'primera_compra') D.primera_compra_mes.push([r[1], r[2], num(r[3])]);
      else if (r[0] === 'alta') D.altas_mes.push([r[1], r[2], num(r[3])]);
    });
    t.TB_PERFIL.forEach(function (r) { if (D[r[0]]) D[r[0]][r[1]] = num(r[2]); });
    D.n_clientes = num(info.clientes_base);
    D.n_metricas = num(info.clientes_con_compra);
    D.corte_pauta = info.corte_pauta || '';
    D.corte_ventas = info.corte_ventas || '';
    D.actualizado = info.actualizado || '';
    return D;
  }

  /** Lee todas las pestañas de la hoja pública y devuelve los datos armados. */
  function cargar(hojaId) {
    const url = function (p) {
      return 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(hojaId) + '/gviz/tq?tqx=out:csv&headers=1&sheet=' +
        encodeURIComponent(p) + '&_=' + Date.now();
    };
    return Promise.all(PESTANAS.map(function (p) {
      return fetch(url(p), { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('No se pudo leer ' + p + ' (' + r.status + ')');
        return r.text();
      }).then(function (txt) { return parseCSV(txt).slice(1); });
    })).then(function (listas) {
      const t = {};
      PESTANAS.forEach(function (p, i) { t[p] = listas[i]; });
      if (!t.TB_INFO.length || !t.TB_PAUTA_MES.length) throw new Error('La hoja del tablero está vacía');
      return armarDatos(t);
    });
  }

  const api = { PESTANAS: PESTANAS, parseCSV: parseCSV, armarDatos: armarDatos, cargar: cargar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.GanaTablero = api;
})(typeof window !== 'undefined' ? window : this);
