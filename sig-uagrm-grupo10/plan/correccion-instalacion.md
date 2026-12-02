# Instalación visible — 0.7.1

El acceso anterior solo se dibujaba después de `beforeinstallprompt`. Ese evento no existe en todos los navegadores y podía llegar antes de que terminara de cargar Supabase. En celular, los avisos también podían desplazar el botón fuera de la parte visible de la barra.

**Instalar app** permanece visible arriba del mapa. Si hay una oferta nativa, abre la confirmación del navegador; si no, abre instrucciones para Android, iPhone/iPad y computadora. Cancelar o fallar no elimina el acceso. Las ofertas se recogen antes de cargar datos y cada evento se utiliza una sola vez. Se indica **App instalada** al recibir confirmación o abrir en modo independiente. La ayuda admite teclado, Escape y retorno del foco.

La barra separa los accesos de los avisos desplazables para mantener la instalación a la vista en celulares. La captura GPS y su cola local conservan su funcionamiento. Para actualizar una versión anterior usa **Buscar actualización → Actualizar aplicación** después de guardar los cambios abiertos; no borres datos del sitio con capturas pendientes.

Enlace principal: https://sig-uagrm-grupo10.pages.dev/.

Referencias de compatibilidad: [MDN: instalación de PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) y [MDN: un uso de prompt por evento](https://developer.mozilla.org/en-US/docs/Web/API/BeforeInstallPromptEvent/prompt).

La evidencia de comprobación y publicación se registra al finalizar en `verificacion-instalacion.json`. No se modifican esquema, oficinas ni archivos originales.
