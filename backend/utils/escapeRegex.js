/** Lets typed text be searched for as it is, including "(", "." and other pattern characters. */
module.exports = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
