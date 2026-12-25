let pending;
export function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (pending) return pending;
  pending = new Promise((resolve, reject) => {
    const url = "https://checkout.razorpay.com/v1/checkout.js";
    const script = document.querySelector(`script[src="${url}"]`) || document.createElement("script");
    const finish = (error) => {
      clearTimeout(timer);
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
      if (error) { script.remove(); pending = undefined; reject(error); }
      else resolve();
    };
    const onLoad = () => finish(window.Razorpay ? null : new Error("Checkout unavailable. Please retry."));
    const onError = () => finish(new Error("Could not load checkout. Check your connection and retry."));
    const timer = setTimeout(onError, 15000);
    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);
    if (!script.isConnected) { script.src = url; script.async = true; document.head.appendChild(script); }
  });
  return pending;
}
