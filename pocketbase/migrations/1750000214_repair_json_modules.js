/// <reference path="../pb_data/types.d.ts" />
//
// 1750000214: REPARO DEFINITIVO das listas de módulos (enabledModules /
// customEnabledModules). A 1750000211 persistiu charcodes + 'products' literal
// no final ("["91","34",...,"products"]"); a 1750000212/1750000213 não salvaram
// porque a lista decodificada já continha 'products'. Aqui: SEMPRE que houver
// charcodes no valor, decodifica e REGRAVA (mesmo sem precisar acrescentar o
// módulo); listas já válidas ganham 'products' se faltar. Idempotente.
migrate(
  (app) => {
    var MODULE = 'products'

    var readJson = function (rec, field) {
      var txt = ''
      try {
        txt = rec.getString(field)
      } catch (e) {
        return ''
      }
      return String(txt || '').trim()
    }

    // Analisa o valor: devolve { list, corrupted }.
    // corrupted = true quando o valor continha charcodes (precisa regravar).
    var parseValue = function (txt) {
      if (!txt || txt.indexOf('[') !== 0) return { list: null, corrupted: false }
      var parsed = null
      try {
        parsed = JSON.parse(txt)
      } catch (e) {
        return { list: null, corrupted: false }
      }
      if (!Array.isArray(parsed)) return { list: null, corrupted: false }

      var digits = []
      var others = []
      for (var i = 0; i < parsed.length; i++) {
        if (/^\d+$/.test(String(parsed[i]))) digits.push(Number(parsed[i]))
        else others.push(String(parsed[i]))
      }
      if (digits.length === 0) return { list: parsed, corrupted: false }

      var corrupted = true
      var original = ''
      for (var j = 0; j < digits.length; j++) original += String.fromCharCode(digits[j])
      var decoded = null
      try {
        decoded = JSON.parse(original)
      } catch (e) {
        decoded = null
      }
      var list = []
      if (Array.isArray(decoded)) {
        for (var k = 0; k < decoded.length; k++) list.push(String(decoded[k]))
      }
      for (var m = 0; m < others.length; m++) {
        // 'products' literal (lixo da 1750000211) é reaproveitado abaixo.
        if (others[m] === MODULE) continue
        list.push(others[m])
      }
      return { list: list, corrupted: corrupted }
    }

    var hasModule = function (list) {
      for (var i = 0; i < list.length; i++) if (list[i] === MODULE) return true
      return false
    }

    var repair = function (collection, field) {
      var records = []
      try {
        records = app.findRecordsByFilter(collection, '')
      } catch (e) {
        return
      }
      for (var i = 0; i < records.length; i++) {
        var rec = records[i]
        var parsed = parseValue(readJson(rec, field))
        if (parsed.list === null) continue
        var list = parsed.list
        if (list.length === 0 && field === 'customEnabledModules') continue
        if (parsed.corrupted || !hasModule(list)) {
          if (!hasModule(list)) list.push(MODULE)
          rec.set(field, list)
          app.save(rec)
          console.log(
            '1750000214: reparado em ' +
              collection +
              ' (' +
              rec.get('name') +
              '), products=' +
              (hasModule(list) ? 'sim' : 'não'),
          )
        }
      }
    }

    repair('plans', 'enabledModules')
    repair('companies', 'customEnabledModules')
  },
  (app) => {
    // Reverso vazio: reparo de dados não tem reverso.
  },
)
