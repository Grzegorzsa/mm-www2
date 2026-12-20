# Todo

===========================================================================================
Sprawdzić czy jest otwarty ruch po IP: https://57.129.71.24/send_mail.php z pominięciem
Cloudflare
-------------------------------------------------------------------------------------------

Do weryfikacji API

- Niedostępny lub wolny SMTP — przy weryfikacji, rejestracji, zakupie i aktywacji. Wysyłka jest oczekiwana przed odpowiedzią, a przy ręcznej weryfikacji także przed zakończeniem transakcji (licenseHelper.ts). Może to dać kolejne 504. Domyślny timeout połączenia Nodemailera to 2 minuty.
- Weryfikacja linkiem — sprawdź, czy powstaje licencja. Jeśli jej utworzenie zawiedzie, strona może nadal pokazać sukces (page.tsx).
- Masowy import Banned Emails i Banned Domains — przetestuj nowe wpisy, istniejące duplikaty oraz jednoczesny import tych samych wartości. Operacje używają wspólnej transakcji, ale obsługa konfliktów wymaga praktycznej weryfikacji (BannedEmails.ts, BannedDomains.ts).
  \===========================================================================================

- Dodać pro tip na temat latencji między nutami i audio

- [browser] Detected `scroll-behavior: smooth` on the `<html>` element. To disable smooth scrolling during route transitions, add `data-scroll-behavior="smooth"` to your <html> element. Learn more: https://nextjs.org/docs/messages/missing-data-scroll-behavior

- thank you page - w zależności czy user jest zalogowany czy nie powinny się pokazywać różne przyciski

- Przejść na webm z kodekiem av1 i mp4 jako fallback!
<video autoplay loop muted playsinline>

<source src="video.webm" type="video/webm; codecs=av1" />
<source src="video.mp4" type="video/mp4" />
Twoja przeglądarka nie obsługuje odtwarzacza wideo.

</video>

- W menu bocznym powinniśmy wiedzieć gdzie się znajdujemy

- Upewnić się, że po zabezpieczeniu witryna UserIP jest widoczny prawidłowo - na podstawie tego działają limity
  (Zrobić endpoint widoczny tylko dla Admina, który pokazywałby ile limitów jaki adres IP wykorzystał)
  Zrobić również endpoint, który zwraca ClientIP - do testowania
