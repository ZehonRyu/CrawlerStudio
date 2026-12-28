# Crawler Studio

Un espacio de trabajo para la recopilación de contenido en múltiples plataformas, pensado para el aprendizaje y la investigación. Ofrece una interfaz web (WebUI) y una herramienta de línea de comandos, y permite recopilar información pública de Xiaohongshu, Douyin, Kuaishou, Bilibili, Weibo, Tieba y Zhihu.

[中文](README.md) | [English](README_en.md) | **Español**

- **Basado en automatización del navegador**: usa [Playwright](https://playwright.dev/) / CDP sobre un navegador real para obtener los parámetros de firma en el contexto de la página, sin necesidad de ingeniería inversa de JS.
- **WebUI lista para usar**: configuración en tres columnas (objetivo / inicio de sesión / salida y ejecución), consola de registros en tiempo real y exploración y exportación de datos, con temas claro y oscuro e interfaz en chino e inglés.

| Tema claro | Tema oscuro |
| --- | --- |
| ![Tema claro](docs/static/images/ui-light.png) | ![Tema oscuro](docs/static/images/ui-dark.png) |

## Funciones

| Plataforma | Búsqueda por palabra clave | ID de publicación | Subcomentarios | Perfil de creador | Caché de sesión | Grupo de proxies IP | Nube de palabras de comentarios |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Xiaohongshu | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Douyin | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Kuaishou | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Bilibili | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Weibo | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Tieba | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Zhihu | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

## Inicio rápido

### 1. Requisitos

- **Python** `>= 3.11` (verificado en 3.13); se recomienda [uv](https://docs.astral.sh/uv/) para gestionar el entorno
- **Node.js** `>= 18` — necesario para compilar la WebUI; el cálculo de firmas de Douyin y Zhihu también requiere Node.js
- Navegador **Chrome**

### 2. Instalar dependencias de Python

```shell
git clone https://github.com/ZehonRyu/CrawlerStudio.git
cd CrawlerStudio
uv sync
```

> El modo CDP (por defecto) usa el Chrome local, por lo que no hace falta descargar los navegadores de Playwright. Si pones `ENABLE_CDP_MODE = False` en `config/base_config.py`, ejecuta antes `uv run playwright install`.

### 3. Iniciar la WebUI

```shell
# Compilar el frontend (salida en api/webui/)
cd webui
npm install
npm run build
cd ..

# Iniciar la API y servir la interfaz en 127.0.0.1:8080
uv run python -m api.main
```

Abre `http://127.0.0.1:8080` en el navegador.

Para desarrollar el frontend, ejecuta ambos procesos por separado:

```shell
# Terminal 1: backend con recarga automática
uv run uvicorn api.main:app --port 8080 --reload

# Terminal 2: servidor de desarrollo de Vite en 5173, con proxy de /api a 8080
cd webui && npm install && npm run dev
```

> En la primera visita se muestra el aviso de uso y después una comprobación automática del entorno (`/api/env/check`). Cuando finaliza correctamente, entras al panel de trabajo.

### 4. Uso por línea de comandos

```shell
# Buscar publicaciones y comentarios por palabra clave (se abre el navegador para iniciar sesión con código QR)
uv run main.py --platform xhs --lt qrcode --type search

# Obtener el detalle y los comentarios de una publicación por ID / URL
uv run main.py --platform xhs --lt qrcode --type detail --specified_id <URL o ID de la publicación>

# Inicio de sesión con cookie
uv run main.py --platform xhs --lt cookie --cookies "<cadena de cookies>" --type search

# Ver todas las opciones
uv run main.py --help
```

Opciones habituales: `--platform`, `--lt` (`qrcode` / `cookie`), `--type` (`search` / `detail` / `creator`), `--keywords`, `--start`, `--get_comment`, `--get_sub_comment`, `--get_media`, `--headless`, `--save_data_option`. La configuración completa está en `config/base_config.py` (comentarios en chino).

### Modo CDP

Ajustes relacionados con CDP en `config/base_config.py`:

- `CDP_CONNECT_EXISTING = False` (por defecto): lanza una instancia de Chrome dedicada (perfil propio, puerto 9222 limitado a `127.0.0.1`). La sesión iniciada con código QR se conserva en ese perfil y se reutiliza en la siguiente ejecución.
- `CDP_CONNECT_EXISTING = True`: se conecta al Chrome que ya estás usando. Activa la depuración remota en `chrome://inspect/#remote-debugging` (o inicia Chrome con `--remote-debugging-port=9222`) y acepta el cuadro de confirmación en menos de 60 segundos tras lanzar la tarea.

Consulta la [guía de CDP](docs/CDP模式使用指南.md) (en chino) para más detalles.

## Descarga de medios

Marca «Download media» en la WebUI o usa `--get_media true` en la línea de comandos para guardar portadas, vídeos e imágenes de publicaciones, agrupados por publicación:

```
data/{platform}/media/{post_id}/
├── cover.jpg     # portada
├── video.mp4     # vídeo (flujo DASH multiplexado en Bilibili)
├── 001.jpg       # imagen de la publicación
└── 001_live.mp4  # vídeo asociado a una foto en vivo (si existe)
```

Compatible con Xiaohongshu, Douyin, Kuaishou, Bilibili y Weibo; Tieba y Zhihu no tienen campos de medios. Si instalas [ffmpeg](https://ffmpeg.org/) obtendrás mayor calidad en los flujos DASH de Bilibili; sin él se usa el enlace directo al mp4. Los fallos de descarga solo se registran en el log y no interrumpen la recopilación.

## Almacenamiento de datos

Se admiten CSV, JSON, JSONL, Excel, SQLite, MySQL y MongoDB — consulta la [guía de almacenamiento](docs/data_storage_guide.md) (en chino).

Más documentación (en chino): [exportación a Excel](docs/excel_export_guide.md), [nube de palabras](docs/词云图使用配置.md), [preguntas frecuentes](docs/常见问题.md).

## Estructura del proyecto

```
├── api/                 # Backend FastAPI: ejecución de tareas, WebSocket de logs, endpoints de datos, estáticos de la WebUI
├── webui/               # Código del frontend (React + Vite + Tailwind CSS)
├── media_platform/      # Implementación de cada plataforma
├── cmd_arg/             # Análisis de argumentos de línea de comandos
├── config/              # Configuración (base_config.py, etc.)
├── store/               # Backends de almacenamiento
├── tools/               # Lanzador de navegador, utilidades CDP, nube de palabras, utilidades de tiempo
├── docs/                # Documentación e imágenes
├── main.py              # Punto de entrada de la CLI
└── pyproject.toml
```

## Referencias y créditos

La implementación se apoya en los siguientes recursos públicos y proyectos de código abierto:

- **Firma de Xiaohongshu**: [Cloxl/xhshow](https://github.com/Cloxl/xhshow)
- **Cliente de Xiaohongshu**: [ReaJason/xhs](https://github.com/ReaJason/xhs)
- **Script de firma de Zhihu**: [tiam-bloom/zhihuQuestionAnswer](https://github.com/tiam-bloom/zhihuQuestionAnswer) (`libs/zhihu.js` está adaptado de su `zhihuvmp.js`)
- **Reenvío de SMS**: [pppscn/SmsForwarder](https://github.com/pppscn/SmsForwarder) (inicio de sesión con teléfono + código)
- **Túnel**: [documentación de ngrok](https://ngrok.com/docs/)
- **Automatización del navegador**: [Playwright](https://playwright.dev/)

## Aviso y descargo de responsabilidad

> [!CAUTION]
> Este proyecto es solo para **aprendizaje personal e investigación sobre scraping**. No lo utilices con fines comerciales ni ilegales.

1. Usar esta herramienta implica haber leído y aceptado todas las cláusulas de [LICENSE](LICENSE).
2. Respeta los términos de servicio y la política de robots de cada plataforma; recopila solo información pública visible y mantén un ritmo de peticiones razonable.
3. No utilices los datos recopilados de forma que vulnere la privacidad, la propiedad intelectual u otros derechos legítimos.
4. Eres el único responsable de las consecuencias legales derivadas del uso de este proyecto.

## Licencia

Se distribuye bajo la **NON-COMMERCIAL LEARNING LICENSE 1.1** — consulta [LICENSE](LICENSE).

Este proyecto es una obra derivada del proyecto de código abierto MediaCrawler (se reconstruyeron la WebUI, el diseño de interacción y la ejecución local); los derechos de autor de la obra original pertenecen a su autor. Según exige la licencia, el aviso de derechos de autor original y la declaración de licencia se conservan íntegramente en `LICENSE`.
