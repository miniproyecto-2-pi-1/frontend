// simple-peer (lo pide el enunciado) está escrito para Node: usa process, Buffer y events, que Vite no lleva
// al navegador. El mismo paquete trae «simplepeer.min.js», una versión ya preparada para el navegador con todo
// eso incluido. Se importa esa: así no hay que tocar la configuración de Vite ni agregar polyfills.
import Peer from "simple-peer/simplepeer.min.js";

export default Peer;
