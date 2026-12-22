export const short = {
  en_US: 'A Bitcoin Full Node by Bitcoin Core',
  es_ES: 'Un nodo completo de Bitcoin por Bitcoin Core',
  de_DE: 'Ein Bitcoin Full Node von Bitcoin Core',
  pl_PL: 'Pełny węzeł Bitcoina od Bitcoin Core',
  fr_FR: 'Un nœud complet de Bitcoin par Bitcoin Core',
}

export const long = {
  en_US:
    'Bitcoin is an innovative payment network and a new kind of money. Bitcoin uses peer-to-peer technology to operate with no central authority or banks; managing transactions and the issuing of bitcoins is carried out collectively by the network. Bitcoin is open-source; its design is public, nobody owns or controls Bitcoin and everyone can take part. Through many of its unique properties, Bitcoin allows exciting uses that could not be covered by any previous payment system.',
  es_ES:
    'Bitcoin es una red de pagos innovadora y un nuevo tipo de dinero. Bitcoin utiliza tecnología peer-to-peer para operar sin autoridad central ni bancos; la gestión de transacciones y la emisión de bitcoins se lleva a cabo colectivamente por la red. Bitcoin es de código abierto; su diseño es público, nadie posee ni controla Bitcoin y todos pueden participar. A través de sus muchas propiedades únicas, Bitcoin permite usos emocionantes que no podrían ser cubiertos por ningún sistema de pago anterior.',
  de_DE:
    'Bitcoin ist ein innovatives Zahlungsnetzwerk und eine neue Art von Geld. Bitcoin verwendet Peer-to-Peer-Technologie, um ohne zentrale Autorität oder Banken zu funktionieren; die Verwaltung von Transaktionen und die Ausgabe von Bitcoins wird kollektiv vom Netzwerk durchgeführt. Bitcoin ist Open-Source; sein Design ist öffentlich, niemand besitzt oder kontrolliert Bitcoin und jeder kann teilnehmen. Durch seine vielen einzigartigen Eigenschaften ermöglicht Bitcoin aufregende Anwendungen, die von keinem früheren Zahlungssystem abgedeckt werden konnten.',
  pl_PL:
    'Bitcoin to innowacyjna sieć płatności i nowy rodzaj pieniądza. Bitcoin wykorzystuje technologię peer-to-peer do działania bez centralnej władzy czy banków; zarządzanie transakcjami i emisja bitcoinów jest realizowana kolektywnie przez sieć. Bitcoin jest open-source; jego projekt jest publiczny, nikt nie posiada ani nie kontroluje Bitcoina i każdy może wziąć udział. Dzięki wielu unikalnym właściwościom Bitcoin umożliwia ekscytujące zastosowania, których nie mógł objąć żaden poprzedni system płatności.',
  fr_FR:
    "Bitcoin est un réseau de paiement innovant et un nouveau type d'argent. Bitcoin utilise la technologie peer-to-peer pour fonctionner sans autorité centrale ni banques. La gestion des transactions et l'émission de bitcoins sont effectuées collectivement par le réseau. Bitcoin est open-source ; sa conception est publique, personne ne possède ni ne contrôle Bitcoin et tout le monde peut y participer. Grâce à ses nombreuses propriétés uniques, Bitcoin permet des utilisations passionnantes qui ne pourraient être couvertes par aucun système de paiement précédent.",
}

export const torDescription = {
  en_US:
    'Required for .onion peer connectivity, onlynet=onion, or when a Tor address is requested.',
  es_ES:
    'Requerido para conectividad de pares .onion, onlynet=onion, o cuando se solicita una dirección Tor.',
  de_DE:
    'Erforderlich für .onion Peer-Konnektivität, onlynet=onion oder wenn eine Tor-Adresse angefordert wird.',
  pl_PL:
    'Wymagany dla połączeń .onion z peerami, onlynet=onion lub gdy żądany jest adres Tor.',
  fr_FR:
    "Requis pour la connectivité .onion entre pairs, onlynet=onion, ou lorsqu'une adresse Tor est demandée.",
}

export const i2pdDescription = {
  en_US: 'Required to connect to peers over I2P.',
  es_ES: 'Requerido para conectarse a pares a través de I2P.',
  de_DE: 'Erforderlich, um Peers über I2P zu erreichen.',
  pl_PL: 'Wymagany do łączenia się z peerami przez I2P.',
  fr_FR: 'Requis pour se connecter à des pairs via I2P.',
}

export const i2pMoved = {
  en_US:
    '**I2P is moving to its own service.** This update removes the I2P router built into Bitcoin. If your node uses I2P, it will be off after the update until you turn it back on and install **I2Pd** from the marketplace; a task on Bitcoin will walk you through it. If I2Pd is already installed, or you use I2P in Onlynet, Private Broadcast or a manual peer, I2P stays on and needs I2Pd running.\n\nA newly installed I2Pd needs time to join the I2P network. Until then, Bitcoin cannot reach I2P peers. If Onlynet allows only I2P, Bitcoin cannot make automatic outbound connections during that time. To shorten the interruption, install and start I2Pd before updating, and give it time to join the network.\n\nYour node keeps its I2P address. Tor and clearnet are not affected.',
  es_ES:
    '**I2P pasa a su propio servicio.** Esta actualización elimina el enrutador I2P integrado en Bitcoin. Si su nodo usa I2P, quedará desactivado tras la actualización hasta que lo vuelva a activar e instale **I2Pd** desde el marketplace; una tarea en Bitcoin le guiará. Si I2Pd ya está instalado, o usa I2P en Onlynet, Transmisión privada o un par manual, I2P sigue activado y necesita I2Pd en ejecución.\n\nUn I2Pd recién instalado necesita tiempo para unirse a la red I2P. Hasta entonces, Bitcoin no puede conectarse a pares I2P. Si Onlynet solo permite I2P, Bitcoin no puede establecer conexiones salientes automáticas durante ese tiempo. Para acortar la interrupción, instale e inicie I2Pd antes de actualizar y deje que se una a la red.\n\nSu nodo conserva su dirección I2P. Tor y clearnet no se ven afectados.',
  de_DE:
    '**I2P wird ein eigener Dienst.** Dieses Update entfernt den in Bitcoin eingebauten I2P-Router. Wenn Ihr Knoten I2P nutzt, ist es nach dem Update ausgeschaltet, bis Sie es wieder einschalten und **I2Pd** aus dem Marktplatz installieren; eine Aufgabe bei Bitcoin führt Sie hindurch. Wenn I2Pd bereits installiert ist oder Sie I2P in Onlynet, für Privaten Broadcast oder einen manuellen Peer nutzen, bleibt I2P eingeschaltet und benötigt den laufenden Dienst I2Pd.\n\nEin neu installiertes I2Pd braucht Zeit, um dem I2P-Netz beizutreten. Bis dahin erreicht Bitcoin keine I2P-Peers. Wenn Onlynet nur I2P zulässt, kann Bitcoin in dieser Zeit keine automatischen ausgehenden Verbindungen aufbauen. Um die Unterbrechung zu verkürzen, installieren und starten Sie I2Pd vor dem Update und geben Sie ihm Zeit, dem Netz beizutreten.\n\nIhr Knoten behält seine I2P-Adresse. Tor und Clearnet sind nicht betroffen.',
  pl_PL:
    '**I2P przechodzi do osobnej usługi.** Ta aktualizacja usuwa router I2P wbudowany w Bitcoina. Jeśli Twój węzeł używa I2P, po aktualizacji będzie ono wyłączone, dopóki nie włączysz go ponownie i nie zainstalujesz **I2Pd** z marketplace; poprowadzi Cię zadanie w usłudze Bitcoin. Jeśli I2Pd jest już zainstalowany albo używasz I2P w Onlynet, Prywatnym rozgłaszaniu lub ręcznie dodanym peerze, I2P pozostaje włączone i wymaga działającej usługi I2Pd.\n\nNowo zainstalowany I2Pd potrzebuje czasu, aby dołączyć do sieci I2P. Do tego czasu Bitcoin nie może połączyć się z peerami I2P. Jeśli Onlynet dopuszcza tylko I2P, Bitcoin w tym czasie nie nawiązuje automatycznych połączeń wychodzących. Aby skrócić przerwę, zainstaluj i uruchom I2Pd przed aktualizacją i daj mu czas na dołączenie do sieci.\n\nWęzeł zachowuje swój adres I2P. Tor i clearnet działają bez zmian.',
  fr_FR:
    '**I2P devient un service à part.** Cette mise à jour retire le routeur I2P intégré à Bitcoin. Si votre nœud utilise I2P, il sera désactivé après la mise à jour jusqu’à ce que vous le réactiviez et installiez **I2Pd** depuis le marketplace ; une tâche dans Bitcoin vous guidera. Si I2Pd est déjà installé, ou si vous utilisez I2P dans Onlynet, Diffusion privée ou un pair manuel, I2P reste activé et nécessite I2Pd en cours d’exécution.\n\nUn I2Pd fraîchement installé a besoin de temps pour rejoindre le réseau I2P. D’ici là, Bitcoin ne peut joindre aucun pair I2P. Si Onlynet n’autorise qu’I2P, Bitcoin ne peut pas établir de connexions sortantes automatiques pendant ce temps. Pour réduire cette interruption, installez et démarrez I2Pd avant la mise à jour, puis laissez-lui le temps de rejoindre le réseau.\n\nVotre nœud conserve son adresse I2P. Tor et le clearnet ne sont pas concernés.',
}
