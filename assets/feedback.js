/* Baxri page-level correction and feedback helper.
   Submissions open the visitor's email client; no feedback backend is implied. */
(() => {
  if (document.getElementById('baxri-feedback')) return;
  const footer = document.querySelector('footer');
  if (!footer) return;
  const section = document.createElement('details');
  section.id = 'baxri-feedback';
  section.className = 'baxri-feedback';
  section.innerHTML = `
    <summary>Suggest a correction or share feedback</summary>
    <p>Found an outdated tool detail, broken link or something we should improve? Send the page and your note to Baxri.</p>
    <form>
      <label class="sr-only" for="baxri-feedback-type">Feedback type</label>
      <select id="baxri-feedback-type" name="type">
        <option>Tool information correction</option>
        <option>Broken link</option>
        <option>Feature or pricing update</option>
        <option>Website feedback</option>
        <option>Other</option>
      </select>
      <label class="sr-only" for="baxri-feedback-message">Your feedback</label>
      <textarea id="baxri-feedback-message" name="message" placeholder="Describe the correction or suggestionâ¦" required></textarea>
      <button type="submit">Prepare email</button>
    </form>
    <p class="baxri-feedback-note">Your email app will open with the page address and your message. Nothing is sent automatically.</p>`;
  section.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const type = section.querySelector('select').value;
    const message = section.querySelector('textarea').value.trim();
    if (!message) return;
    const subject = encodeURIComponent(`Baxri feedback: ${type}`);
    const body = encodeURIComponent(`Page: ${location.href}\nType: ${type}\n\n${message}`);
    location.href = `mailto:baxri.official@gmail.com?subject=${subject}&body=${body}`;
  });
  footer.parentNode.insertBefore(section, footer);
})();
