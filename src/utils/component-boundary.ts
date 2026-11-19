/** A synchronous boundary for independent optional components. Never alters inputs. */
export type ComponentResult<T> = {ok:true;value:T}|{ok:false;error:unknown};
/**
 * Report a local failure without interrupting sibling components. Reporters must
 * present a visible diagnostic. A throwing reporter is logged, not rethrown.
 * The operation remains responsible for rollback and owned-resource cleanup.
 * Async operations must await/catch separately; do not pass an async callback.
 */
export function attemptComponent<T>(name:string, operation:()=>T, report:(name:string,error:unknown)=>void):ComponentResult<T> {
 try { return {ok:true,value:operation()}; }
 catch(error) {
  try { report(name,error); } catch(reportError) { console.error('Component diagnostic failed',name,reportError,error); }
  return {ok:false,error};
 }
}
