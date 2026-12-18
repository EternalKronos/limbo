/* Preposiciones que van con cada palabra (dependent prepositions), nivel B2–C2: palabra | preposición | español */
window.PREPS = `accuse|of|acusar de
accustomed|to|acostumbrado a
addicted|to|adicto a
afraid|of|tener miedo de
agree|with|estar de acuerdo con (alguien)
aim|at|apuntar a, estar dirigido a
amazed|at|asombrado por
angry|with|enfadado con (alguien)
anxious|about|preocupado por
apologise|for|disculparse por
apply|for|solicitar (un puesto)
approve|of|aprobar, ver con buenos ojos
ashamed|of|avergonzado de
attitude|towards|actitud hacia
aware|of|consciente de
bad|at|malo en (algo)
believe|in|creer en
belong|to|pertenecer a
benefit|from|beneficiarse de
blame|for|culpar de
bored|with|aburrido de
capable|of|capaz de
care|about|importarle a uno
cause|of|causa de
charge|with|acusar de (un delito)
comment|on|comentar sobre
compare|with|comparar con
complain|about|quejarse de
concentrate|on|concentrarse en
concerned|about|preocupado por
confident|of|seguro de
congratulate|on|felicitar por
consist|of|consistir en, estar formado por
contribute|to|contribuir a
cope|with|hacer frente a
crazy|about|loco por
critical|of|crítico con
deal|with|ocuparse de
decrease|in|descenso de
demand|for|demanda de
depend|on|depender de
dependent|on|dependiente de
devoted|to|dedicado a
die|of|morir de (una enfermedad)
different|from|distinto de
disappointed|with|decepcionado con
dream|of|soñar con
eager|for|ansioso por
engaged|to|prometido con
envious|of|envidioso de
equivalent|to|equivalente a
excited|about|emocionado por
experienced|in|con experiencia en
famous|for|famoso por
familiar|with|familiarizado con
fond|of|aficionado a, cariño a
forgive|for|perdonar por
fed up|with|harto de
good|at|bueno en (algo)
guilty|of|culpable de
increase|in|aumento de
independent|of|independiente de
insist|on|insistir en
interested|in|interesado en
involved|in|implicado en
jealous|of|celoso de
keen|on|aficionado a, con ganas de
key|to|clave de
kind|to|amable con
lack|of|falta de
laugh|at|reírse de
listen|to|escuchar
married|to|casado con
need|for|necesidad de
nervous|about|nervioso por
object|to|oponerse a
obsessed|with|obsesionado con
opposed|to|en contra de
participate|in|participar en
pay|for|pagar (algo)
pleased|with|contento con
polite|to|educado con
popular|with|popular entre
prefer|to|preferir a
prevent|from|impedir
proud|of|orgulloso de
provide|with|proporcionar, dotar de
reason|for|razón de
recover|from|recuperarse de
refer|to|referirse a
rely|on|depender de, confiar en
remind|of|recordar a (parecerse)
replace|with|sustituir por
reply|to|responder a
resistant|to|resistente a
responsible|for|responsable de
result|in|dar como resultado
rich|in|rico en
satisfied|with|satisfecho con
scared|of|asustado de
sensitive|to|sensible a
short|of|escaso de
similar|to|parecido a
solution|to|solución a
specialise|in|especializarse en
succeed|in|conseguir, tener éxito en
suffer|from|sufrir de
superior|to|superior a
sure|of|seguro de
surprised|at|sorprendido por
suspicious|of|desconfiado de
sympathetic|to|comprensivo con
take part|in|participar en
think|of|pensar en, opinar de
tired|of|cansado de, harto de
typical|of|típico de
upset|about|disgustado por
used|to|acostumbrado a
wait|for|esperar a
warn|about|advertir de
worried|about|preocupado por
worry|about|preocuparse por`.split("\n").map(l => { const [w, p, es] = l.split("|"); return { w, p, es }; });
