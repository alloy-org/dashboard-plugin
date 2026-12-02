// Show agenda failures with a retry action and access to the source note when its content cannot be read.
import { noteUrlFromUUID } from "app-util";
import NoteEditor from "dashboard/note-editor";
import { useState } from "react";
import { navigateToNote } from "util/goal-notes";
import WidgetWrapper from "dashboard/widget-wrapper";

// ----------------------------------------------------------------------------------------------
// @desc Show the agenda error and open its source in Amplenote or the existing development note editor.
// @param {object} props - An object with the following properties:
//   - {object} app - Amplenote app bridge
//   - {JSX.Element} dateControl - The widget's date control, shown above the message
//   - {string} message - Error text
//   - {string|null} noteUuid - Source note to offer a link to, when its content could not be read
//   - {function} onRetry - Runs the agenda generation again
//   - {string|null} retryLinkText - When given, the retry is this inline link after the message instead of a button
// @returns {JSX.Element} Agenda error state or source note editor.
export default function ProposedAgendaMessage({ app, dateControl, message, noteUuid = null, onRetry, retryLinkText = null }) {
  const [inspectingNote, setInspectingNote] = useState(false);

  // ----------------------------------------------------------------------------------------------
  // @desc Run the retry from the inline link without following its placeholder href.
  // @param {object} event - Link click.
  const retryFromLink = event => {
    event.preventDefault();
    onRetry();
  };

  // ----------------------------------------------------------------------------------------------
  // @desc Open the source note without leaving the dashboard in development mode.
  // @param {object} event - Source link click.
  const openSourceNote = async event => {
    event.preventDefault();
    const result = await navigateToNote(app, noteUuid);
    if (result?.devEdit) setInspectingNote(true);
  };

  return (
    <WidgetWrapper widgetId="proposed-agenda">
      { dateControl }
      { inspectingNote ? <NoteEditor app={ app } noteUUID={ noteUuid } onBack={ () => setInspectingNote(false) } />
        : <div className="proposed-agenda-message" role="alert">
            <p>
              { message }
              { retryLinkText ? <> <a className="proposed-agenda-retry-link" href="#" onClick={ retryFromLink }>{ retryLinkText }</a>.</> : null }
            </p>
            { noteUuid ? <a href={ noteUrlFromUUID(noteUuid) } onClick={ openSourceNote }>View source note</a> : null }
            { retryLinkText ? null : <button className="proposed-agenda-retry" onClick={ onRetry }>Try again</button> }
          </div> }
    </WidgetWrapper>
  );
}
