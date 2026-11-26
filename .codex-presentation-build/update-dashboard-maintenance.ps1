$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$pptx = Join-Path (Get-Location) 'presentaciones\exposicion-dashboard-mantenimiento.pptx'
$temp = Join-Path (Get-Location) 'presentaciones\exposicion-dashboard-mantenimiento.updated.pptx'
$updates = @{
  'ppt/slides/slide5.xml' = @{
    'Fecha · tipo de mantenimiento' = 'Fecha · tipo (preventivo o correctivo)'
    'Técnico responsable' = 'Técnico que hizo el trabajo'
    'Costo opcional · observaciones' = 'Costo · trabajo realizado'
    'El tipo y el técnico son obligatorios; el costo puede quedar vacío.' = 'Ejemplos: limpieza preventiva, ajuste o reparación de una pieza.'
  }
  'ppt/slides/slide6.xml' = @{
    'PantallaInventario encuentra el equipo por id y agrega la nueva entrada a su arreglo de mantenimientos.' = 'Cada intervención se vincula al equipo por su id y se agrega a su historial.'
    'El modal muestra fecha, tipo, técnico, costo y observaciones.' = 'Ejemplo: INV-0007 · reparación · cambio de pieza · $180.000.'
  }
  'ppt/notesSlides/notesSlide5.xml' = @{
    '1 minuto y 10 segundos. ModalDetalleEquipo captura fecha, tipo, técnico, costo y observaciones. La fecha inicia con la fecha actual. Para guardar, el sistema exige tipo y técnico, mientras que el costo es opcional. Al preparar la entrada, agrega un identificador y convierte el costo a número; si el campo está vacío, conserva null. Si el guardado tiene éxito, el formulario limpia los campos del tipo y técnico para que la próxima entrada empiece vacía. Así se evita mezclar los datos de dos mantenimientos diferentes.' = '1 minuto y 10 segundos. El historial se lleva por equipo: cada registro describe una intervención concreta, no una nota general del inventario. En ModalDetalleEquipo se diligencian cinco datos. La fecha indica cuándo se hizo el trabajo; el tipo distingue mantenimiento preventivo, como limpieza y revisión, de uno correctivo, como reparar o reemplazar una pieza; el técnico identifica a quien lo realizó; el costo registra el gasto en pesos y puede quedar vacío si no se conoce o no aplica; y las observaciones describen el trabajo y sus hallazgos, por ejemplo: limpieza interna, ventilador ruidoso y cambio de ventilador. El tipo y el técnico son obligatorios. El sistema agrega un id al registro y convierte el costo a número. Así, cada equipo conserva una bitácora útil para consultar qué se hizo, cuándo, quién lo hizo y cuánto costó.'
  }
  'ppt/notesSlides/notesSlide6.xml' = @{
    '1 minuto y 20 segundos. agregarMantenimiento recibe el identificador del equipo y la entrada. Recorre la lista y actualiza solo el equipo correspondiente. La entrada se agrega al inicio del arreglo y luego se guarda la lista mediante guardarEnStorage. Si el almacenamiento falla, se devuelve un error y no se informa que la operación fue exitosa. Si se guarda bien, también se actualiza el equipo que está abierto en el modal y se muestra un aviso. El modal recorre sus mantenimientos y presenta cada entrada. La asociación por id mantiene la trazabilidad de cada activo.' = '1 minuto y 20 segundos. Al guardar, agregarMantenimiento recibe el id del equipo y la entrada. Recorre el inventario, busca ese id y coloca la nueva intervención al inicio de mantenimientos. Después guarda la lista completa con guardarEnStorage. Por eso, si el registro corresponde al equipo INV-0007, no aparece en los demás equipos: queda asociado únicamente a ese activo. El modal presenta el historial de ese equipo y, para cada intervención, muestra tipo y fecha, técnico, costo y observaciones. Un ejemplo sería: 12 de mayo, reparación correctiva, técnico Carlos Pérez, costo de 180.000 pesos, observación “se cambió el ventilador y se verificó el encendido”. Si el equipo recibe otra revisión meses después, se añade otra entrada y ambas quedan disponibles para consulta. Esta bitácora ayuda a conocer fallas repetidas, trabajos previos, gasto acumulado y quién atendió el activo. Si falla el almacenamiento, la app informa el error y no presenta la operación como guardada.'
  }
}
$source = [System.IO.Compression.ZipFile]::OpenRead($pptx)
try {
  $dest = [System.IO.Compression.ZipFile]::Open($temp, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($entry in $source.Entries) {
      $newEntry = $dest.CreateEntry($entry.FullName, [System.IO.Compression.CompressionLevel]::Optimal)
      $inStream = $entry.Open()
      $outStream = $newEntry.Open()
      try {
        if ($updates.ContainsKey($entry.FullName)) {
          $reader = [System.IO.StreamReader]::new($inStream)
          $xml = $reader.ReadToEnd()
          foreach ($oldText in $updates[$entry.FullName].Keys) {
            $oldXml = [System.Security.SecurityElement]::Escape($oldText)
            $newXml = [System.Security.SecurityElement]::Escape($updates[$entry.FullName][$oldText])
            if (-not $xml.Contains("<a:t>$oldXml</a:t>")) { throw "Texto original no encontrado en $($entry.FullName): $oldText" }
            $xml = $xml.Replace("<a:t>$oldXml</a:t>", "<a:t>$newXml</a:t>")
          }
          $bytes = [System.Text.UTF8Encoding]::new($false).GetBytes($xml)
          $outStream.Write($bytes, 0, $bytes.Length)
          $reader.Dispose()
        } else {
          $inStream.CopyTo($outStream)
        }
      } finally {
        $inStream.Dispose()
        $outStream.Dispose()
      }
    }
  } finally { $dest.Dispose() }
} finally { $source.Dispose() }
[System.IO.File]::Replace((Resolve-Path $temp), (Resolve-Path $pptx), (Join-Path (Get-Location) '.codex-presentation-build\exposicion-dashboard-mantenimiento.original.pptx'))
Write-Output 'Updated the maintenance slides and speaker notes.'
