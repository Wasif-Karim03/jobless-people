// Visible-text projection for this pipeline's generated LaTeX, not a general TeX interpreter.
// Candidate-fact checks still inspect source AND extracted PDF independently.
export function latexVisibleText(source) {
  const marker='\\begin{document}', start=source.indexOf(marker);
  const body=start<0?source:source.slice(start+marker.length).split('\\end{document}')[0];
  function render(s){
    let out='',i=0;
    const space=()=>{while(/\s/.test(s[i]||'')&&i<s.length)i++;};
    function group(open='{',close='}'){
      space();if(s[i]!==open)return '';i++;let depth=1,text='';
      while(i<s.length){const c=s[i++];if(c==='\\'&&i<s.length){text+=c+s[i++];continue;}if(c===open)depth++;if(c===close&&!--depth)break;text+=c;}
      return text;
    }
    while(i<s.length){
      const c=s[i++];
      if(c==='%'){while(i<s.length&&s[i]!=='\n')i++;out+=' ';continue;}
      if(c!=='\\'){out+=(c==='{'||c==='}')?' ':c==='$'?'':c;continue;}
      if(!/[A-Za-z@]/.test(s[i]||'')){const n=s[i++]||'';if(n==='\\'){space();if(s[i]==='[')group('[',']');out+=' ';}else out+=/[\%$&#_{}]/.test(n)?n:' ';continue;}
      let name='';while(/[A-Za-z@]/.test(s[i]||'')&&i<s.length)name+=s[i++];if(s[i]==='*')i++;
      if(['newcommand','renewcommand','providecommand'].includes(name)){space();if(s[i]==='{')group();else{if(s[i]==='\\')i++;while(/[A-Za-z@]/.test(s[i]||'')&&i<s.length)i++;}space();while(s[i]==='['){group('[',']');space();}group();continue;}
      if(name==='href'){group();out+=render(group());continue;}
      if(name==='textcolor'){group();out+=render(group());continue;}
      if(name==='url'){out+=render(group());continue;}
      const skip={fontsize:2,color:1,fontfamily:1,setlength:2,addtolength:2,vspace:1,hspace:1,phantom:1,vphantom:1,hphantom:1,definecolor:3};
      if(Object.hasOwn(skip,name)){for(let n=0;n<skip[name];n++)group();continue;}
      if(name==='begin'||name==='end'){const env=group();if(name==='begin'){space();if(s[i]==='[')group('[',']');if(['tabular','tabular*','tabularx'].includes(env)){group();if(env!=='tabular')group();}}out+=' ';continue;}
      if(['textendash','textemdash'].includes(name))out+='-';
      else if(name==='textbar')out+='|';
      else if(name==='textbackslash')out+='\\';
      else if(name==='textless')out+='<';else if(name==='textgreater')out+='>';
      // Formatting/custom resume macros leave their literal arguments visible.
      else out+=' ';
    }
    return out;
  }
  return render(body).replace(/\s+/g,' ').trim();
}
